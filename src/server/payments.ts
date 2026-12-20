import "server-only";
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { carts, cartItems, orderEvents, orderItems, orders, paymentEvents, payments, productVariants, type PaymentEventSource } from "@/db/schema";
import type { AppDb } from "@/db/types";
import { assertTransition, type Actor } from "@/lib/order-state";
import { isVerifyError } from "@/lib/verifymn/errors";
import type { VerifyClient } from "@/lib/verifymn/types";

// Payment state (Implementation Plan §1.3–1.6). Everything takes its database and Verify.MN client as arguments,
// so the same code runs on Neon in the app and on PGlite in the tests. Wiring lives in src/server/payment-service.ts.
//
// Invariants:
// - Only markPaid() moves an order to `paid`, inside one transaction that locks the payment row first.
//   A second callback, a racing poll or the cron finds the payment already `paid` and does nothing.
// - A payment is `paid` only if Verify.MN itself said PAID (we GET the invoice; the callback is only a hint)
//   and the amount equals what we asked for.
// - Stock is reserved at checkout and given back exactly once (order_items.restocked_qty).

export type PaymentDeps = { db: AppDb; verify: VerifyClient };

const ACTOR_LABEL: Record<Actor, string> = { payment: "QPay", system: "Систем", customer: "Хэрэглэгч", admin: "Админ", refund: "Админ" };

export async function logPaymentEvent(
  db: AppDb,
  e: { paymentId?: number | null; invoiceId?: string | null; orderId?: number | null; source: PaymentEventSource; type: string; error?: string | null },
) {
  await db.insert(paymentEvents).values({
    paymentId: e.paymentId ?? null,
    invoiceId: e.invoiceId ?? null,
    orderId: e.orderId ?? null,
    source: e.source,
    type: e.type,
    error: e.error ?? null,
  });
}

/* ---------- Stock ---------- */

class OutOfStock extends Error {}

/** Gives back everything of this order not yet given back. Idempotent. */
export async function releaseStock(tx: AppDb, orderId: number) {
  await tx.execute(sql`
    update ${productVariants} v set stock = v.stock + (oi.qty - oi.restocked_qty)
    from ${orderItems} oi
    where oi.order_id = ${orderId} and oi.variant_id = v.id and oi.qty > oi.restocked_qty`);
  await tx.update(orderItems).set({ restockedQty: sql`${orderItems.qty}` }).where(eq(orderItems.orderId, orderId));
}

/** Takes the stock of a cancelled order again (late payment). All or nothing: throws OutOfStock. */
async function reacquireStock(tx: AppDb, orderId: number) {
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  for (const it of items) {
    if (!it.variantId) throw new OutOfStock(it.name);
    const take = it.restockedQty; // what was given back on cancel
    if (take === 0) continue;
    const got = await tx
      .update(productVariants)
      .set({ stock: sql`${productVariants.stock} - ${take}` })
      .where(and(eq(productVariants.id, it.variantId), sql`${productVariants.stock} >= ${take}`))
      .returning({ id: productVariants.id });
    if (got.length === 0) throw new OutOfStock(it.name);
  }
  await tx.update(orderItems).set({ restockedQty: 0 }).where(eq(orderItems.orderId, orderId));
}

/* ---------- Cancelling ---------- */

/**
 * pending → cancelled + restock. Returns false if the order was not pending (already paid, already cancelled)
 * or, when userId is given, not this user's. The open invoice stays watched: a late payment is handled by markPaid.
 */
export async function cancelPendingOrder(db: AppDb, orderId: number, opts: { actor: Actor; note: string; userId?: string }) {
  return db.transaction(async (tx) => {
    const [o] = await tx
      .update(orders)
      .set({ status: "cancelled", updatedAt: sql`now()` })
      .where(and(eq(orders.id, orderId), eq(orders.status, "pending"), opts.userId ? eq(orders.userId, opts.userId) : undefined))
      .returning({ id: orders.id });
    if (!o) return false;
    assertTransition("pending", "cancelled", opts.actor);
    await releaseStock(tx, orderId);
    await tx.insert(orderEvents).values({ orderId, status: "cancelled", note: opts.note, actor: ACTOR_LABEL[opts.actor] });
    return true;
  });
}

/** Cancels pending orders whose stock hold has run out (cron). */
export async function expireHolds(db: AppDb, limit = 50) {
  const due = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "pending"), lt(orders.holdExpiresAt, sql`now()`)))
    .orderBy(asc(orders.holdExpiresAt))
    .limit(limit);
  let cancelled = 0;
  for (const { id } of due) {
    if (await cancelPendingOrder(db, id, { actor: "system", note: "Төлбөрийн хугацаа дууссан тул цуцлагдлаа" })) cancelled++;
  }
  return cancelled;
}

/* ---------- markPaid ---------- */

export type MarkPaidOutcome =
  | "paid" // first confirmation: order pending → paid
  | "late_paid" // order had been cancelled; stock taken again → paid
  | "needs_refund" // money arrived but the order can't be fulfilled (no stock, or already paid by another invoice)
  | "amount_mismatch"
  | "already" // this invoice was processed before (duplicate callback, racing poll/cron)
  | "unknown_invoice";

export type MarkPaidResult = { outcome: MarkPaidOutcome; orderId?: number; paymentId?: number };

/** True when the caller should run the one-time "order paid" side effects (confirmation email, eBarimt, low stock). */
export const isFirstPaid = (r: MarkPaidResult) => r.outcome === "paid" || r.outcome === "late_paid";

/**
 * Records a payment that Verify.MN confirmed (status PAID, read with GET /qpay/invoices/{id}).
 * Never call this with data taken only from a callback URL.
 */
export async function markPaid(
  db: AppDb,
  input: { invoiceId: string; amount: number; paidAt?: string | null; source: PaymentEventSource },
): Promise<MarkPaidResult> {
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.invoiceId, input.invoiceId)).for("update");
    if (!p) {
      await logPaymentEvent(tx, { invoiceId: input.invoiceId, source: input.source, type: "unknown_invoice", error: "PAID invoice not in our database" });
      return { outcome: "unknown_invoice" };
    }
    const ref = { paymentId: p.id, invoiceId: p.invoiceId, orderId: p.orderId, source: input.source };
    if (p.status === "paid" || p.status === "paid_needs_refund" || p.status === "amount_mismatch") {
      await logPaymentEvent(tx, { ...ref, type: "duplicate" });
      return { outcome: "already", orderId: p.orderId, paymentId: p.id };
    }
    const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();

    if (input.amount !== p.amountMnt) {
      await tx.update(payments).set({ status: "amount_mismatch", paidAt, error: `paid ${input.amount}, expected ${p.amountMnt}`, updatedAt: sql`now()` }).where(eq(payments.id, p.id));
      await logPaymentEvent(tx, { ...ref, type: "amount_mismatch", error: `paid ${input.amount}, expected ${p.amountMnt}` });
      return { outcome: "amount_mismatch", orderId: p.orderId, paymentId: p.id };
    }

    const [o] = await tx.select().from(orders).where(eq(orders.id, p.orderId)).for("update");
    const needsRefund = async (why: string) => {
      await tx.update(payments).set({ status: "paid_needs_refund", paidAt, error: why, updatedAt: sql`now()` }).where(eq(payments.id, p.id));
      await logPaymentEvent(tx, { ...ref, type: "paid_needs_refund", error: why });
      return { outcome: "needs_refund" as const, orderId: p.orderId, paymentId: p.id };
    };

    let outcome: "paid" | "late_paid";
    if (o.status === "pending" && o.totalMnt === input.amount) {
      outcome = "paid";
    } else if (o.status === "cancelled" && o.totalMnt === input.amount) {
      try {
        await tx.transaction((sp) => reacquireStock(sp, o.id)); // savepoint: a partial grab is rolled back
      } catch (e) {
        if (e instanceof OutOfStock) return needsRefund(`late payment, no stock for "${e.message}"`);
        throw e;
      }
      outcome = "late_paid";
    } else {
      return needsRefund(`order is ${o.status}`); // e.g. already paid through another invoice
    }

    assertTransition(o.status, "paid", "payment");
    await tx.update(orders).set({ status: "paid", paymentMethod: "qpay", holdExpiresAt: null, updatedAt: sql`now()` }).where(eq(orders.id, o.id));
    await tx.update(payments).set({ status: "paid", paidAt, error: null, updatedAt: sql`now()` }).where(eq(payments.id, p.id));
    await tx.insert(orderEvents).values({
      orderId: o.id,
      status: "paid",
      note: outcome === "late_paid" ? "QPay-аар төлөгдсөн (хугацаа дууссаны дараа)" : "QPay-аар төлөгдсөн",
      actor: ACTOR_LABEL.payment,
    });
    await logPaymentEvent(tx, { ...ref, type: outcome });

    // The bought lines leave the customer's cart (anything added since stays).
    if (o.userId) {
      await tx.delete(cartItems).where(
        and(
          inArray(cartItems.cartId, tx.select({ id: carts.id }).from(carts).where(eq(carts.userId, o.userId))),
          inArray(cartItems.variantId, tx.select({ v: sql<number>`${orderItems.variantId}` }).from(orderItems).where(eq(orderItems.orderId, o.id))),
        ),
      );
    }
    return { outcome, orderId: o.id, paymentId: p.id };
  });
}

/* ---------- Checking an invoice with Verify.MN ---------- */

export type RefreshResult =
  | { checked: false } // throttled, or nothing to check
  | { checked: true; status: "OPEN" | "EXPIRED" | "PAID"; paid?: MarkPaidResult }
  | { checked: true; error: string };

/**
 * Asks Verify.MN about one open invoice and records the answer.
 * Throttled to one call per invoice per 3 s across all callers (Plan §1.4); `force` skips the throttle (callback).
 */
export async function refreshPayment(
  deps: PaymentDeps,
  paymentId: number,
  opts: { source: PaymentEventSource; force?: boolean; timeoutMs?: number },
): Promise<RefreshResult> {
  const { db, verify } = deps;
  const [p] = await db
    .update(payments)
    .set({ lastCheckedAt: sql`now()` })
    .where(
      and(
        eq(payments.id, paymentId),
        eq(payments.status, "open"),
        opts.force ? undefined : or(isNull(payments.lastCheckedAt), lt(payments.lastCheckedAt, sql`now() - interval '3 seconds'`)),
      ),
    )
    .returning();
  if (!p?.invoiceId) return { checked: false };

  let inv;
  try {
    inv = await verify.getInvoice(p.invoiceId, { timeoutMs: opts.timeoutMs });
  } catch (e) {
    const error = isVerifyError(e) ? e.code : "ERROR";
    await logPaymentEvent(db, { paymentId: p.id, invoiceId: p.invoiceId, orderId: p.orderId, source: opts.source, type: "check_failed", error });
    return { checked: true, error };
  }

  if (inv.status === "PAID") {
    return { checked: true, status: "PAID", paid: await markPaid(db, { invoiceId: p.invoiceId, amount: inv.amount, paidAt: inv.paidAt, source: opts.source }) };
  }
  if (inv.status === "EXPIRED") {
    const done = await db
      .update(payments)
      .set({ status: "expired", updatedAt: sql`now()` })
      .where(and(eq(payments.id, p.id), eq(payments.status, "open")))
      .returning({ id: payments.id });
    if (done.length) await logPaymentEvent(db, { paymentId: p.id, invoiceId: p.invoiceId, orderId: p.orderId, source: opts.source, type: "expired" });
  }
  return { checked: true, status: inv.status };
}

/** The payment to show for an order: the live one if any, else the latest. */
export async function currentPayment(db: AppDb, orderId: number) {
  const [p] = await db
    .select()
    .from(payments)
    .where(eq(payments.orderId, orderId))
    .orderBy(sql`(${payments.status} in ('creating', 'open')) desc`, sql`${payments.createdAt} desc`)
    .limit(1);
  return p ?? null;
}
