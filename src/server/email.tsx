import "server-only";
import { and, eq, gte, inArray, isNull, notExists, sql } from "drizzle-orm";
import { Resend } from "resend";
import { db } from "@/db";
import { emailMessages, orderItems, orders, paymentEvents, payments, productVariants, products, refunds, type OrderStatus } from "@/db/schema";
import { AdminAlertEmail, EbarimtReceiptEmail, OrderConfirmationEmail, OrderDeliveredEmail, OrderRefundedEmail, OrderShippedEmail, type OrderEmailData } from "@/emails/order-emails";
import { SUPPORT_EMAIL, TIME_ZONE } from "@/lib/constants";
import { emailEnv } from "@/lib/env";
import { formatMnt, orderNumber } from "@/lib/utils";
import { deliverEmail, retryEmails, type EmailDeps, type OutgoingEmail } from "./email-core";

// Wires email-core to the app: Resend, message builders (rebuildable from the DB, so the cron can retry them) and the
// triggers called from payments, admin actions and the cron. Sending never throws into its caller.

let resend: Resend | null = null;
export function emailDeps(): EmailDeps {
  const env = emailEnv();
  if (!env.RESEND_API_KEY) return { db, send: null };
  resend ??= new Resend(env.RESEND_API_KEY);
  const client = resend;
  return {
    db,
    send: async (m) => {
      const r = await client.emails.send({ from: env.EMAIL_FROM, to: m.to, subject: m.subject, html: m.html, text: m.text, replyTo: SUPPORT_EMAIL }, { idempotencyKey: m.idempotencyKey });
      return r.error ? { error: `${r.error.name}: ${r.error.message}` } : { id: r.data!.id };
    },
  };
}
const appUrl = () => emailEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");

/* ---------- Data ---------- */

async function orderData(orderId: number): Promise<(OrderEmailData & { email: string; status: OrderStatus }) | null> {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!o) return null;
  const items = await db
    .select({ name: orderItems.name, options: orderItems.options, qty: orderItems.qty, unitPriceMnt: orderItems.unitPriceMnt })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId))
    .orderBy(orderItems.id);
  return {
    id: o.id,
    email: o.email,
    status: o.status,
    createdAt: o.createdAt,
    customerName: o.shippingAddress?.name ?? null,
    items,
    subtotalMnt: o.subtotalMnt,
    shippingMnt: o.shippingMnt,
    taxMnt: o.taxMnt,
    totalMnt: o.totalMnt,
    refundedMnt: o.refundedMnt,
    shippingMethod: o.shippingMethod,
    address: o.shippingAddress,
    carrier: o.carrier,
    trackingNumber: o.trackingNumber,
  };
}

/* ---------- Builders (also used by the cron to rebuild a failed message) ---------- */

export type OrderEmailKind = "confirmation" | "shipped" | "delivered";

export async function buildOrderEmail(kind: OrderEmailKind, orderId: number, key = `order-${kind}-${orderId}`): Promise<OutgoingEmail | null> {
  const o = await orderData(orderId);
  if (!o) return null;
  const n = orderNumber(o.id);
  const url = appUrl();
  const subject =
    kind === "confirmation" ? `${n} захиалга баталгаажлаа` : kind === "shipped" ? `${n} хүргэлтэд гарлаа` : `${n} хүргэгдлээ`;
  const Template = kind === "confirmation" ? OrderConfirmationEmail : kind === "shipped" ? OrderShippedEmail : OrderDeliveredEmail;
  return { key, kind, orderId, to: o.email, subject, react: <Template order={o} appUrl={url} /> };
}

async function buildRefundEmail(refundId: number): Promise<OutgoingEmail | null> {
  const [r] = await db.select({ orderId: refunds.orderId, amountMnt: refunds.amountMnt }).from(refunds).where(eq(refunds.id, refundId));
  const o = r && (await orderData(r.orderId));
  if (!o) return null;
  return {
    key: `order-refund-${refundId}`,
    kind: "refund",
    orderId: o.id,
    to: o.email,
    subject: `${orderNumber(o.id)}: ${formatMnt(r.amountMnt)} буцаагдлаа`,
    react: <OrderRefundedEmail order={o} amountMnt={r.amountMnt} appUrl={appUrl()} />,
  };
}

/** Admin alert; null when ADMIN_ALERT_EMAIL isn't set (dev). */
function adminAlert(key: string, kind: string, title: string, lines: string[], link?: { href: string; label: string }, orderId?: number): OutgoingEmail | null {
  const to = emailEnv().ADMIN_ALERT_EMAIL;
  if (!to) {
    console.warn(`[email] admin alert not sent (ADMIN_ALERT_EMAIL not set): ${title}`);
    return null;
  }
  return { key, kind, orderId: orderId ?? null, to, subject: `[Maison] ${title}`, react: <AdminAlertEmail title={title} lines={lines} link={link} appUrl={appUrl()} /> };
}

async function buildLowStock(variantId: number, day: string) {
  const [v] = await db
    .select({ sku: productVariants.sku, stock: productVariants.stock, threshold: productVariants.lowStockThreshold, productId: products.id, name: products.name })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(productVariants.id, variantId));
  if (!v) return null;
  return adminAlert(
    `admin-lowstock-${variantId}-${day}`,
    "admin-lowstock",
    `Нөөц багассан: ${v.name}`,
    [`${v.name} (${v.sku}) — ${v.stock} ширхэг үлдсэн (доод хязгаар ${v.threshold}).`, "Нөөцөө нөхөх эсвэл барааг түр хаах хэрэгтэй эсэхийг шалгаарай."],
    { href: `/admin/products/${v.productId}`, label: "Бараа засах" },
  );
}

async function buildPaymentIssue(paymentId: number) {
  const [p] = await db.select({ orderId: payments.orderId, status: payments.status, amountMnt: payments.amountMnt, error: payments.error }).from(payments).where(eq(payments.id, paymentId));
  if (!p || (p.status !== "paid_needs_refund" && p.status !== "amount_mismatch")) return null;
  const n = orderNumber(p.orderId);
  return adminAlert(
    `admin-payment-${paymentId}`,
    "admin-payment",
    p.status === "amount_mismatch" ? `Төлбөрийн дүн зөрсөн: ${n}` : `Буцаах шаардлагатай төлбөр: ${n}`,
    [
      p.status === "amount_mismatch" ? `${n}: төлөгдсөн дүн нэхэмжлэхээс зөрсөн (${p.error ?? ""}).` : `${n}: ${formatMnt(p.amountMnt)} орж ирсэн боловч захиалгыг биелүүлэх боломжгүй (${p.error ?? "нөөц дууссан эсвэл давхар төлбөр"}).`,
      "Мөнгийг банкаар гараар буцааж, захиалгын хуудсанд бүртгэнэ үү.",
    ],
    { href: `/admin/orders/${p.orderId}`, label: "Захиалга нээх" },
    p.orderId,
  );
}

const OWNER_TEXT: Record<string, string> = {
  INSUFFICIENT_BALANCE: "Verify.MN-ийн үлдэгдэл дууссан — QPay нэхэмжлэх үүсэхгүй байна. Console-оос цэнэглэнэ үү.",
  SETTINGS_INCOMPLETE: "Verify.MN-ийн тохиргоо дутуу (данс, брэнд, QPay) — нэхэмжлэх үүсэхгүй байна.",
};
function buildOwnerAlert(code: string, hour: string) {
  return adminAlert(`admin-owner-${code}-${hour}`, "admin-owner", `Verify.MN: ${code}`, [OWNER_TEXT[code] ?? `Verify.MN ${code} алдаа буцаалаа. Console-оос шалгана уу.`], {
    href: "/admin",
    label: "Хянах самбар",
  });
}

/** Rebuilds a stored message from its key (the cron's retry path). */
async function rebuild(row: { key: string; kind: string; orderId: number | null }): Promise<OutgoingEmail | null> {
  const parts = row.key.split("-");
  if (row.kind === "confirmation" || row.kind === "shipped" || row.kind === "delivered") return row.orderId ? buildOrderEmail(row.kind, row.orderId, row.key) : null;
  if (row.kind === "refund") return buildRefundEmail(Number(parts.at(-1)));
  if (row.kind === "admin-lowstock") return buildLowStock(Number(parts[2]), parts.slice(3).join("-"));
  if (row.kind === "admin-payment") return buildPaymentIssue(Number(parts[2]));
  if (row.kind === "admin-owner") return buildOwnerAlert(parts[2], parts.slice(3).join("-"));
  return null; // "receipt": the lottery number is not stored, so it can't be resent
}

/* ---------- Triggers ---------- */

async function safely(what: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    console.error(`[email] ${what} failed:`, e instanceof Error ? e.message : e);
  }
}
const ubDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date()); // YYYY-MM-DD
const ubHour = () => `${ubDay()}T${new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", hourCycle: "h23" }).format(new Date())}`;

export function sendOrderEmail(kind: OrderEmailKind, orderId: number, opts: { resend?: boolean } = {}) {
  return safely(`${kind} ${orderId}`, async () => {
    const key = opts.resend ? `order-${kind}-${orderId}-r${Date.now()}` : undefined;
    const m = await buildOrderEmail(kind, orderId, key);
    if (!m) return;
    const outcome = await deliverEmail(emailDeps(), m);
    if (kind === "confirmation" && outcome === "sent") await db.update(orders).set({ confirmationEmailSentAt: sql`now()` }).where(eq(orders.id, orderId));
  });
}

export const sendRefundEmail = (refundId: number) =>
  safely(`refund ${refundId}`, async () => {
    const m = await buildRefundEmail(refundId);
    if (m) await deliverEmail(emailDeps(), m);
  });

/** eBarimt: the lottery number exists only in memory here — it is emailed and then forgotten (Verify.MN rule). */
export const sendReceiptEmail = (orderId: number, r: { lottery: string | null; ddtd: string | null; amountMnt: number }) =>
  safely(`receipt ${orderId}`, async () => {
    const [o] = await db.select({ email: orders.email }).from(orders).where(eq(orders.id, orderId));
    if (!o) return;
    await deliverEmail(emailDeps(), {
      key: `order-receipt-${orderId}-${r.ddtd ?? Date.now()}`,
      kind: "receipt",
      orderId,
      to: o.email,
      subject: `${orderNumber(orderId)} — И-баримт`,
      react: <EbarimtReceiptEmail orderId={orderId} ddtd={r.ddtd} lottery={r.lottery} amountMnt={r.amountMnt} appUrl={appUrl()} />,
    });
  });

export const sendLowStockAlerts = (variantIds: number[]) =>
  safely("low stock", async () => {
    const day = ubDay();
    for (const id of variantIds) {
      const m = await buildLowStock(id, day);
      if (m) await deliverEmail(emailDeps(), m);
    }
  });

/**
 * Cron: retries failed messages, sends confirmations that never got a row (crash before the email step), and alerts
 * the owner about payments needing a manual refund and Verify.MN account problems (once per hour per code).
 */
export async function emailCron() {
  const deps = emailDeps();
  let sent = await retryEmails(deps, rebuild);
  // A confirmation that went out on a retry marks its order too.
  await db.execute(sql`
    update orders o set confirmation_email_sent_at = m.sent_at
    from email_messages m
    where m.order_id = o.id and m.kind = 'confirmation' and m.status = 'sent' and o.confirmation_email_sent_at is null`);

  const missing = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        inArray(orders.status, ["paid", "processing", "shipped", "delivered", "partially_refunded"]),
        isNull(orders.confirmationEmailSentAt),
        gte(orders.updatedAt, sql`now() - interval '3 days'`),
        notExists(db.select({ x: sql`1` }).from(emailMessages).where(and(eq(emailMessages.orderId, orders.id), eq(emailMessages.kind, "confirmation")))),
      ),
    )
    .limit(20);
  for (const { id } of missing) await sendOrderEmail("confirmation", id);

  const issues = await db
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        inArray(payments.status, ["paid_needs_refund", "amount_mismatch"]),
        gte(payments.updatedAt, sql`now() - interval '7 days'`),
        notExists(db.select({ x: sql`1` }).from(emailMessages).where(eq(emailMessages.key, sql`'admin-payment-' || ${payments.id}`))),
      ),
    )
    .limit(20);
  for (const { id } of issues) {
    const m = await buildPaymentIssue(id);
    if (m && (await deliverEmail(deps, m)) === "sent") sent++;
  }

  const owner = await db
    .selectDistinct({ code: paymentEvents.error })
    .from(paymentEvents)
    .where(and(inArray(paymentEvents.error, Object.keys(OWNER_TEXT)), gte(paymentEvents.processedAt, sql`now() - interval '1 hour'`)));
  for (const { code } of owner) {
    const m = code ? buildOwnerAlert(code, ubHour()) : null;
    if (m && (await deliverEmail(deps, m)) === "sent") sent++;
  }
  return { emailsSent: sent, confirmationsQueued: missing.length };
}
