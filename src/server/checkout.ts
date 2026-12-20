import "server-only";
import { createHash } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  cartItems,
  orderEvents,
  orderItems,
  orders,
  payments,
  products,
  productVariants,
  type Address,
  type ReceiptType,
  type ShippingMethod,
} from "@/db/schema";
import type { AppDb } from "@/db/types";
import { ORDER_HOLD_MINUTES, QPAY_MAX_AMOUNT_MNT, QPAY_MIN_AMOUNT_MNT, STORE_NAME } from "@/lib/constants";
import { quote } from "@/lib/pricing";
import { formatMnt, orderNumber } from "@/lib/utils";
import { customerMessage, isVerifyError } from "@/lib/verifymn/errors";
import { cancelPendingOrder, logPaymentEvent, type PaymentDeps } from "./payments";

// Checkout (Implementation Plan §2, phase 5.3):
//   price the cart again from the DB → check 100 – 100,000,000₮ → ONE transaction (take stock, order, item snapshot,
//   event, payment `creating`) → outside it, create the Verify.MN invoice → `open`, or `create_failed` + restock.

export type PricedLine = {
  variantId: number;
  productId: number;
  name: string;
  sku: string;
  options: string | null;
  imageUrl: string;
  unitPriceMnt: number;
  qty: number;
  stock: number;
  active: boolean;
};

/** The cart's lines with today's prices and stock, straight from the DB (never from the client). */
export async function priceCart(db: AppDb, cartId: string): Promise<PricedLine[]> {
  const rows = await db
    .select({
      variantId: productVariants.id,
      productId: products.id,
      name: products.name,
      sku: productVariants.sku,
      color: productVariants.color,
      size: productVariants.size,
      colors: products.colors,
      image: sql<string | null>`(select m.url from product_media m where m.product_id = "products"."id" and m.type = 'image' order by m.position limit 1)`,
      unitPriceMnt: productVariants.priceMnt,
      qty: cartItems.qty,
      stock: productVariants.stock,
      status: products.status,
    })
    .from(cartItems)
    .innerJoin(productVariants, eq(productVariants.id, cartItems.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(cartItems.createdAt), asc(productVariants.id));
  return rows.map((r) => ({
    variantId: r.variantId,
    productId: r.productId,
    name: r.name,
    sku: r.sku,
    options: [r.color, r.size].filter(Boolean).join(" · ") || null,
    imageUrl: r.colors.find((c) => c.name === r.color)?.image ?? r.image ?? "/placeholders/cat-living.svg",
    unitPriceMnt: r.unitPriceMnt,
    qty: r.qty,
    stock: r.stock,
    active: r.status === "active",
  }));
}

/** Same lines at the same prices → same hash. One live pending order per user + hash (double-submit guard). */
export function cartHash(lines: Pick<PricedLine, "variantId" | "qty" | "unitPriceMnt">[]) {
  const key = [...lines]
    .sort((a, b) => a.variantId - b.variantId)
    .map((l) => `${l.variantId}x${l.qty}@${l.unitPriceMnt}`)
    .join(",");
  return createHash("sha256").update(key).digest("hex");
}

export type CheckoutInput = {
  userId: string;
  email: string;
  cartId: string;
  address: Address;
  shippingMethod: ShippingMethod;
  receipt: { type: ReceiptType; consumerNo?: string | null; customerRegNo?: string | null };
};

export type CheckoutErrorCode = "EMPTY" | "STOCK" | "AMOUNT" | "PAYMENT";
export type CheckoutResult = { ok: true; orderId: number; existing: boolean } | { ok: false; code: CheckoutErrorCode; message: string; orderId?: number };

export type CheckoutDeps = PaymentDeps & {
  /** Where Verify.MN should call back for this order; undefined → no callback (polling + cron only). */
  callbackUrl?: (orderId: number) => string | undefined;
  /** Invoice creation timeout per attempt. */
  timeoutMs?: number;
};

class StockShort extends Error {}

const pgCode = (e: unknown): string | undefined => {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code ?? err?.cause?.code;
};

export const invoiceDescription = (orderId: number) => `${STORE_NAME} ${orderNumber(orderId)}`;

export async function createOrder(deps: CheckoutDeps, input: CheckoutInput): Promise<CheckoutResult> {
  const { db } = deps;
  const lines = (await priceCart(db, input.cartId)).filter((l) => l.active && l.stock > 0);
  if (lines.length === 0) return { ok: false, code: "EMPTY", message: "Таны сагсанд төлөх бараа алга." };
  const short = lines.find((l) => l.qty > l.stock);
  if (short) return { ok: false, code: "STOCK", message: `"${short.name}" — зөвхөн ${short.stock} ширхэг үлдсэн байна. Сагсаа шинэчлээд дахин оролдоно уу.` };

  const q = quote(
    lines.reduce((s, l) => s + l.unitPriceMnt * l.qty, 0),
    input.shippingMethod,
  );
  if (q.totalMnt < QPAY_MIN_AMOUNT_MNT || q.totalMnt > QPAY_MAX_AMOUNT_MNT) {
    return { ok: false, code: "AMOUNT", message: `QPay-аар ${formatMnt(QPAY_MIN_AMOUNT_MNT)}–${formatMnt(QPAY_MAX_AMOUNT_MNT)} хүртэлх дүнг төлөх боломжтой.` };
  }

  const hash = cartHash(lines);
  const findExisting = async () => {
    const [o] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.userId, input.userId), eq(orders.cartHash, hash), eq(orders.status, "pending")))
      .limit(1);
    return o?.id;
  };
  const existing = await findExisting();
  if (existing) return { ok: true, orderId: existing, existing: true };

  let created: { orderId: number; paymentId: number };
  try {
    created = await db.transaction(async (tx) => {
      // Take the stock line by line; a line that can't be covered rolls the whole order back.
      for (const l of lines) {
        const got = await tx
          .update(productVariants)
          .set({ stock: sql`${productVariants.stock} - ${l.qty}` })
          .where(and(eq(productVariants.id, l.variantId), sql`${productVariants.stock} >= ${l.qty}`))
          .returning({ id: productVariants.id });
        if (got.length === 0) throw new StockShort(l.name);
      }
      const [o] = await tx
        .insert(orders)
        .values({
          userId: input.userId,
          email: input.email,
          phone: input.address.phone,
          status: "pending",
          ...q,
          shippingMethod: input.shippingMethod,
          shippingAddress: input.address,
          paymentMethod: "qpay",
          cartHash: hash,
          holdExpiresAt: sql`now() + make_interval(mins => ${ORDER_HOLD_MINUTES})`,
          receiptType: input.receipt.type,
          receiptConsumerNo: input.receipt.type === "citizen" ? input.receipt.consumerNo || null : null,
          receiptCustomerRegNo: input.receipt.type === "organization" ? input.receipt.customerRegNo || null : null,
        })
        .returning({ id: orders.id });
      await tx.insert(orderItems).values(
        lines.map((l) => ({
          orderId: o.id,
          productId: l.productId,
          variantId: l.variantId,
          name: l.name,
          sku: l.sku,
          options: l.options,
          imageUrl: l.imageUrl,
          unitPriceMnt: l.unitPriceMnt,
          qty: l.qty,
        })),
      );
      await tx.insert(orderEvents).values({ orderId: o.id, status: "pending", note: "Захиалга үүсч, төлбөр хүлээгдэж байна", actor: "Хэрэглэгч" });
      const [p] = await tx
        .insert(payments)
        .values({ orderId: o.id, idempotencyKey: `order-${o.id}-1`, amountMnt: q.totalMnt, status: "creating" })
        .returning({ id: payments.id });
      return { orderId: o.id, paymentId: p.id };
    });
  } catch (e) {
    if (e instanceof StockShort) return { ok: false, code: "STOCK", message: `"${e.message}" барааны үлдэгдэл саяхан дууссан. Сагсаа шинэчлээд дахин оролдоно уу.` };
    if (pgCode(e) === "23505") {
      // A second submit of the same cart won the race: send this one to the same order.
      const id = await findExisting();
      if (id) return { ok: true, orderId: id, existing: true };
    }
    throw e;
  }

  const invoice = await createInvoiceFor(deps, created.paymentId, "create");
  if (!invoice.ok) return { ok: false, code: "PAYMENT", message: invoice.message, orderId: created.orderId };
  return { ok: true, orderId: created.orderId, existing: false };
}

/**
 * Creates (or, with the same Idempotency-Key and body, re-fetches) the Verify.MN invoice for a `creating` payment.
 * On final failure: payment → create_failed, order → cancelled + restock.
 */
export async function createInvoiceFor(deps: CheckoutDeps, paymentId: number, source: "create" | "cron"): Promise<{ ok: true } | { ok: false; message: string }> {
  const { db, verify } = deps;
  const [p] = await db.select().from(payments).where(eq(payments.id, paymentId));
  if (!p || p.status !== "creating") return { ok: true };
  const body = { amount: p.amountMnt, description: invoiceDescription(p.orderId), callbackUrl: deps.callbackUrl?.(p.orderId) };
  let inv;
  try {
    inv = await verify.createInvoice(p.idempotencyKey, body, { timeoutMs: deps.timeoutMs });
  } catch (e) {
    const code = isVerifyError(e) ? e.code : "ERROR";
    await db.update(payments).set({ status: "create_failed", error: code, updatedAt: sql`now()` }).where(and(eq(payments.id, p.id), eq(payments.status, "creating")));
    await logPaymentEvent(db, { paymentId: p.id, orderId: p.orderId, source, type: "create_failed", error: code });
    await cancelPendingOrder(db, p.orderId, { actor: "system", note: "QPay нэхэмжлэх үүсгэж чадаагүй тул цуцлагдлаа" });
    return { ok: false, message: customerMessage(e) };
  }
  await db
    .update(payments)
    .set({
      status: "open",
      invoiceId: inv.invoiceId,
      qrText: inv.qrText,
      qrImage: inv.qrImage || null,
      urls: inv.urls,
      expiresAt: new Date(inv.expiresAt),
      updatedAt: sql`now()`,
    })
    .where(and(eq(payments.id, p.id), eq(payments.status, "creating")));
  await logPaymentEvent(db, { paymentId: p.id, invoiceId: inv.invoiceId, orderId: p.orderId, source, type: "invoice_created" });
  return { ok: true };
}
