"use server";

import { eq, sql } from "drizzle-orm";
import { refresh, updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { ORDER_STATUSES, orders, PRODUCT_STATUSES, products, productVariants } from "@/db/schema";
import type { ProductInput } from "@/lib/admin-product";
import { requireAdmin } from "@/lib/auth/server";
import { recordRefund, updateFulfillment, type AdminResult } from "@/server/admin-orders";
import { saveProductCore, type SaveResult } from "@/server/admin-products";
import { reissueAfterRefund, settleReceipt } from "@/server/ebarimt";
import { sendOrderEmail, sendRefundEmail } from "@/server/email";
import { ebarimtDeps, ebarimtEnabled } from "@/server/payment-service";

// Admin server actions. Each is a public endpoint: requireAdmin() first (non-admins get a 404),
// then the input is validated here and the business rule is checked again in the core function.

const id = z.number().int().positive().max(2_147_483_647);
const invalid = { ok: false as const, error: "Буруу хүсэлт." };
const adminName = (u: { name?: string | null; email: string }) => u.name || u.email;

/* ---------- Products ---------- */

export async function saveProduct(input: ProductInput): Promise<SaveResult> {
  await requireAdmin();
  const r = await saveProductCore(db, input);
  if (r.ok) updateTag("products");
  return r;
}

export async function setProductStatus(input: { productId: number; status: (typeof PRODUCT_STATUSES)[number] }): Promise<AdminResult> {
  await requireAdmin();
  const p = z.object({ productId: id, status: z.enum(PRODUCT_STATUSES) }).safeParse(input);
  if (!p.success) return invalid;
  const done = await db.update(products).set({ status: p.data.status, updatedAt: sql`now()` }).where(eq(products.id, p.data.productId)).returning({ id: products.id });
  if (!done.length) return { ok: false, error: "Бараа олдсонгүй." };
  updateTag("products");
  return { ok: true };
}

export async function setVariantStock(input: { variantId: number; stock: number }): Promise<AdminResult> {
  await requireAdmin();
  const p = z.object({ variantId: id, stock: z.number().int().min(0).max(1_000_000) }).safeParse(input);
  if (!p.success) return { ok: false, error: "Нөөц 0-ээс их бүхэл тоо байна." };
  const done = await db.update(productVariants).set({ stock: p.data.stock }).where(eq(productVariants.id, p.data.variantId)).returning({ id: productVariants.id });
  if (!done.length) return { ok: false, error: "Хувилбар олдсонгүй." };
  updateTag("products");
  return { ok: true };
}

/**
 * Draft copy for the editor. Phase 6 ships a deterministic mock; phase 8 swaps in the real model
 * (Implementation Plan 6.2). The admin always reviews the text before saving.
 */
export async function draftProductCopy(input: { name: string; category: string; highlights: string[] }) {
  await requireAdmin();
  const p = z.object({ name: z.string().trim().min(1).max(200), category: z.string().max(100), highlights: z.array(z.string().max(300)).max(20) }).safeParse(input);
  if (!p.success) return { ok: false as const, error: "Эхлээд барааны нэрийг оруулна уу." };
  const { name, category, highlights } = p.data;
  const points = highlights.filter(Boolean).slice(0, 3);
  const description =
    `${name} — ${category ? `${category.toLowerCase()} ангиллын ` : ""}өдөр тутамд хэрэглэхэд зориулсан, чанартай материалаар хийгдсэн бүтээгдэхүүн.` +
    (points.length ? ` Онцлог: ${points.join("; ")}.` : "") +
    " Энгийн, цэвэрхэн загвар нь ямар ч орчинд зохицоно.";
  return {
    ok: true as const,
    mock: true,
    description,
    seoTitle: `${name} | Maison`.slice(0, 70),
    seoDescription: description.slice(0, 157).trimEnd() + (description.length > 157 ? "…" : ""),
  };
}

/* ---------- Orders ---------- */

export async function updateOrderFulfillment(input: { orderId: number; to: string; carrier?: string; trackingNumber?: string }): Promise<AdminResult> {
  const user = await requireAdmin();
  const p = z
    .object({ orderId: id, to: z.enum(ORDER_STATUSES), carrier: z.string().max(100).optional(), trackingNumber: z.string().max(100).optional() })
    .safeParse(input);
  if (!p.success) return invalid;
  const r = await updateFulfillment(db, p.data.orderId, p.data, adminName(user));
  if (r.ok) {
    refresh();
    const to = p.data.to;
    if (to === "shipped" || to === "delivered") after(() => sendOrderEmail(to, p.data.orderId));
  }
  return r;
}

/** Sends the order confirmation again (customer asked for it, or the first one bounced). */
export async function resendConfirmation(input: { orderId: number }): Promise<AdminResult> {
  await requireAdmin();
  const p = z.object({ orderId: id }).safeParse(input);
  if (!p.success) return invalid;
  const [o] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, p.data.orderId));
  if (!o || o.status === "pending" || o.status === "cancelled") return { ok: false, error: "Төлөгдөөгүй захиалгад баталгаажуулах имэйл илгээхгүй." };
  await sendOrderEmail("confirmation", p.data.orderId, { resend: true });
  refresh();
  return { ok: true };
}

export type RefundActionResult = AdminResult & { warning?: string };

export async function refundOrder(input: {
  orderId: number;
  amountMnt: number;
  bankReference: string;
  reason: string;
  restock: { orderItemId: number; qty: number }[];
}): Promise<RefundActionResult> {
  const user = await requireAdmin();
  const p = z
    .object({
      orderId: id,
      amountMnt: z.number().int().positive().max(1_000_000_000),
      bankReference: z.string().trim().min(1).max(100),
      reason: z.string().trim().min(1).max(500),
      restock: z.array(z.object({ orderItemId: id, qty: z.number().int().min(0).max(10_000) })).max(200),
    })
    .safeParse(input);
  if (!p.success) return { ok: false, error: "Дүн, банкны гүйлгээний дугаар, шалтгааныг бөглөнө үү." };
  const r = await recordRefund(db, { ...p.data, adminId: user.id, adminName: adminName(user) });
  if (!r.ok) return r;
  if (p.data.restock.some((x) => x.qty > 0)) updateTag("products");
  refresh();
  if (r.refundId) {
    const refundId = r.refundId;
    after(() => sendRefundEmail(refundId));
  }
  // The refund is recorded either way; the receipt follows (cancel + reissue for what the customer kept).
  if (ebarimtEnabled()) {
    const e = await reissueAfterRefund(ebarimtDeps(), p.data.orderId);
    if (!e.ok) return { ok: true, warning: e.error };
  }
  return { ok: true };
}

export async function retryEbarimt(input: { orderId: number }): Promise<AdminResult> {
  await requireAdmin();
  const p = z.object({ orderId: id }).safeParse(input);
  if (!p.success) return invalid;
  if (!ebarimtEnabled()) return { ok: false, error: "И-баримт идэвхгүй байна (EBARIMT_ENABLED)." };
  // Also finishes a refund recorded while the receipt was still being issued (cancel + reissue).
  const r = await settleReceipt(ebarimtDeps(), p.data.orderId);
  refresh();
  return r.ok ? { ok: true } : r;
}
