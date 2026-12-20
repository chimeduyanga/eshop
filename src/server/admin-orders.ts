import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { orderEvents, orderItems, orders, productVariants, refunds, type OrderStatus } from "@/db/schema";
import type { AppDb } from "@/db/types";
import { canTransition, ORDER_STATUS_LABELS } from "@/lib/order-state";
import { formatMnt } from "@/lib/utils";
import { releaseStock } from "@/server/payments";

// Admin order changes (Implementation Plan phase 6.3–6.4). Testable: take the database as an argument.
// Every status change is checked against the state machine on the server, whatever the UI offered.

export type AdminResult = { ok: true } | { ok: false; error: string };

const pgCode = (e: unknown): string | undefined => {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code ?? err?.cause?.code;
};

/** Fulfilment: paid → processing → shipped (carrier + tracking required) → delivered. */
export async function updateFulfillment(
  db: AppDb,
  orderId: number,
  input: { to: OrderStatus; carrier?: string; trackingNumber?: string },
  adminName: string,
): Promise<AdminResult> {
  const carrier = input.carrier?.trim() || null;
  const tracking = input.trackingNumber?.trim() || null;
  if (input.to === "shipped" && (!carrier || !tracking)) return { ok: false, error: "Хүргэлтэд гаргахын тулд хүргэгч болон tracking дугаар заавал." };
  return db.transaction(async (tx) => {
    const [o] = await tx.select({ status: orders.status }).from(orders).where(eq(orders.id, orderId)).for("update");
    if (!o) return { ok: false, error: "Захиалга олдсонгүй." };
    if (!canTransition(o.status, input.to, "admin")) {
      return { ok: false, error: `«${ORDER_STATUS_LABELS[o.status]}» төлөвөөс «${ORDER_STATUS_LABELS[input.to]}» руу шилжүүлэх боломжгүй.` };
    }
    await tx
      .update(orders)
      .set({ status: input.to, ...(input.to === "shipped" && { carrier, trackingNumber: tracking }), updatedAt: sql`now()` })
      .where(eq(orders.id, orderId));
    // Admin cancel of an unpaid order gives the held stock back (a late payment is still handled by markPaid).
    if (input.to === "cancelled") await releaseStock(tx, orderId);
    await tx.insert(orderEvents).values({
      orderId,
      status: input.to,
      note: input.to === "shipped" ? `${carrier} · ${tracking}` : null,
      actor: adminName,
    });
    return { ok: true };
  });
}

export type RefundInput = {
  orderId: number;
  amountMnt: number;
  /** The bank transfer's reference (the money is sent from the bank first; this only records it). Unique. */
  bankReference: string;
  reason: string;
  /** Units to put back on the shelf, per order item. */
  restock: { orderItemId: number; qty: number }[];
  adminId: string;
  adminName: string;
};

/**
 * Records a manual refund (ASSUMPTION C3–C4): the admin already transferred the money; we record amount,
 * bank reference and reason, never the customer's bank details. Status follows the amount:
 * all refunded → refunded, otherwise partially_refunded.
 */
export async function recordRefund(db: AppDb, input: RefundInput): Promise<AdminResult & { status?: OrderStatus; refundId?: number }> {
  const bankReference = input.bankReference.trim();
  const reason = input.reason.trim();
  if (!Number.isInteger(input.amountMnt) || input.amountMnt <= 0) return { ok: false, error: "Буцаах дүн 1₮-с их бүхэл тоо байна." };
  if (!bankReference) return { ok: false, error: "Банкны гүйлгээний дугаар заавал." };
  if (!reason) return { ok: false, error: "Шалтгаан заавал." };
  try {
    return await db.transaction(async (tx) => {
      const [o] = await tx.select().from(orders).where(eq(orders.id, input.orderId)).for("update");
      if (!o) return { ok: false, error: "Захиалга олдсонгүй." };
      const remaining = o.totalMnt - o.refundedMnt;
      if (input.amountMnt > remaining) return { ok: false, error: `Ихдээ ${formatMnt(remaining)} буцаах боломжтой.` };
      const refunded = o.refundedMnt + input.amountMnt;
      const to: OrderStatus = refunded === o.totalMnt ? "refunded" : "partially_refunded";
      if (!canTransition(o.status, to, "refund")) return { ok: false, error: "Энэ захиалгад буцаалт бүртгэх боломжгүй (төлөгдөөгүй эсвэл цуцлагдсан)." };

      // Restock: never more than was bought and not yet put back.
      for (const r of input.restock.filter((x) => x.qty > 0)) {
        const [it] = await tx
          .update(orderItems)
          .set({ restockedQty: sql`${orderItems.restockedQty} + ${r.qty}` })
          .where(and(eq(orderItems.id, r.orderItemId), eq(orderItems.orderId, o.id), sql`${orderItems.restockedQty} + ${r.qty} <= ${orderItems.qty}`))
          .returning({ variantId: orderItems.variantId, name: orderItems.name });
        if (!it) throw new UserError("Буцааж агуулахад оруулах тоо худалдан авсан тооноос хэтэрсэн байна.");
        if (it.variantId) await tx.update(productVariants).set({ stock: sql`${productVariants.stock} + ${r.qty}` }).where(eq(productVariants.id, it.variantId));
      }

      const [refund] = await tx.insert(refunds).values({ orderId: o.id, amountMnt: input.amountMnt, reason, bankReference, createdBy: input.adminId }).returning({ id: refunds.id });
      await tx.update(orders).set({ status: to, refundedMnt: refunded, updatedAt: sql`now()` }).where(eq(orders.id, o.id));
      await tx.insert(orderEvents).values({ orderId: o.id, status: to, note: `Буцаалт ${formatMnt(input.amountMnt)} · ${bankReference} · ${reason}`, actor: input.adminName });
      return { ok: true as const, status: to, refundId: refund.id };
    });
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    if (pgCode(e) === "23505") return { ok: false, error: "Энэ банкны гүйлгээний дугаар өмнө нь бүртгэгдсэн байна." };
    throw e;
  }
}

class UserError extends Error {}
