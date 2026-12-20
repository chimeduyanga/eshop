import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  categories,
  ebarimtReceipts,
  emailMessages,
  orderEvents,
  orderItems,
  orders,
  paymentEvents,
  payments,
  productMedia,
  products,
  productVariants,
  refunds,
  type OrderStatus,
} from "@/db/schema";
import { TIME_ZONE } from "@/lib/constants";

// Admin reads. Every page that uses these calls requireAdmin() first.

/** Orders that brought money in (net of refunds). */
export const REVENUE_STATUSES: OrderStatus[] = ["paid", "processing", "shipped", "delivered", "partially_refunded", "refunded"];
const net = sql<number>`coalesce(sum(${orders.totalMnt} - ${orders.refundedMnt}), 0)::bigint`;
const firstImage = sql<string | null>`(select m.url from product_media m where m.product_id = "products"."id" and m.type = 'image' order by m.position limit 1)`;

/** Codes that mean the owner must act in the Verify.MN console (top up, finish settings). */
const OWNER_CODES = ["INSUFFICIENT_BALANCE", "SETTINGS_INCOMPLETE", "UNAUTHORIZED", "SCOPE_NOT_ALLOWED", "IP_NOT_ALLOWED", "ACCOUNT_FROZEN", "SERVICE_DISABLED"];

async function windowTotals(fromDaysAgo: number, toDaysAgo: number) {
  const [r] = await db
    .select({ revenue: net, count: sql<number>`count(*)::int` })
    .from(orders)
    .where(
      and(
        inArray(orders.status, REVENUE_STATUSES),
        gte(orders.createdAt, sql`now() - make_interval(days => ${fromDaysAgo})`),
        sql`${orders.createdAt} < now() - make_interval(days => ${toDaysAgo})`,
      ),
    );
  return { revenue: Number(r.revenue), count: r.count };
}

const pct = (now: number, before: number) => (before === 0 ? (now === 0 ? 0 : null) : Math.round(((now - before) / before) * 100));

export async function getDashboard() {
  const [cur, prev] = await Promise.all([windowTotals(30, 0), windowTotals(60, 30)]);
  const aov = cur.count ? Math.round(cur.revenue / cur.count) : 0;
  const prevAov = prev.count ? Math.round(prev.revenue / prev.count) : 0;

  const day = sql`(${orders.createdAt} at time zone ${TIME_ZONE})::date`;
  const [series, top, lowStock, recent, problems, payIssues, receiptIssues, ownerAlerts] = await Promise.all([
    db.execute<{ date: string; revenue: string }>(sql`
      select to_char(d, 'YYYY-MM-DD') as date, coalesce(r.revenue, 0) as revenue
      from generate_series((now() at time zone ${TIME_ZONE})::date - 89, (now() at time zone ${TIME_ZONE})::date, interval '1 day') d
      left join (
        select ${day} as day, sum(${orders.totalMnt} - ${orders.refundedMnt}) as revenue from ${orders}
        where ${orders.status} in (${sql.join(REVENUE_STATUSES.map((s) => sql`${s}`), sql`, `)}) and ${orders.createdAt} > now() - interval '91 days'
        group by 1
      ) r on r.day = d::date
      order by d`),
    db
      .select({
        id: products.id,
        name: products.name,
        image: firstImage,
        units: sql<number>`sum(${orderItems.qty})::int`,
        revenue: sql<number>`sum(${orderItems.qty} * ${orderItems.unitPriceMnt})::bigint`,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .where(and(inArray(orders.status, REVENUE_STATUSES), gte(orders.createdAt, sql`now() - interval '30 days'`)))
      .groupBy(products.id)
      .orderBy(desc(sql`sum(${orderItems.qty} * ${orderItems.unitPriceMnt})`))
      .limit(5),
    lowStockRows(),
    db
      .select({ id: orders.id, status: orders.status, totalMnt: orders.totalMnt, createdAt: orders.createdAt, email: orders.email, address: orders.shippingAddress })
      .from(orders)
      .orderBy(desc(orders.createdAt))
      .limit(6),
    db
      .select({ id: paymentEvents.id, type: paymentEvents.type, error: paymentEvents.error, source: paymentEvents.source, orderId: paymentEvents.orderId, at: paymentEvents.processedAt })
      .from(paymentEvents)
      .where(and(isNotNull(paymentEvents.error), gte(paymentEvents.processedAt, sql`now() - interval '14 days'`), ne(paymentEvents.type, "duplicate")))
      .orderBy(desc(paymentEvents.processedAt))
      .limit(12),
    db
      .select({ id: payments.id, orderId: payments.orderId, status: payments.status, amountMnt: payments.amountMnt, error: payments.error, at: payments.updatedAt })
      .from(payments)
      .where(inArray(payments.status, ["paid_needs_refund", "amount_mismatch"]))
      .orderBy(desc(payments.updatedAt))
      .limit(20),
    db
      .select({ id: ebarimtReceipts.id, orderId: ebarimtReceipts.orderId, status: ebarimtReceipts.status, error: ebarimtReceipts.error, at: ebarimtReceipts.updatedAt })
      .from(ebarimtReceipts)
      .where(sql`${ebarimtReceipts.status} in ('failed', 'unknown') or (${ebarimtReceipts.error} is not null and ${ebarimtReceipts.status} <> 'returned')`)
      .orderBy(desc(ebarimtReceipts.updatedAt))
      .limit(20),
    db
      .select({ error: paymentEvents.error, at: sql<Date>`max(${paymentEvents.processedAt})` })
      .from(paymentEvents)
      .where(and(inArray(paymentEvents.error, OWNER_CODES), gte(paymentEvents.processedAt, sql`now() - interval '24 hours'`)))
      .groupBy(paymentEvents.error),
  ]);

  return {
    kpis: [
      { label: "Орлого (30 хоног)", money: cur.revenue, delta: pct(cur.revenue, prev.revenue) },
      { label: "Захиалга", count: cur.count, delta: pct(cur.count, prev.count) },
      { label: "Дундаж захиалга", money: aov, delta: pct(aov, prevAov) },
      { label: "Нөөц багассан", count: lowStock.length, delta: null },
    ],
    series: series.rows.map((r) => ({ date: r.date, revenue: Number(r.revenue) })),
    topProducts: top.map((t) => ({ ...t, revenue: Number(t.revenue) })),
    lowStock,
    recentOrders: recent,
    paymentProblems: problems,
    paymentsNeedingAction: payIssues,
    receiptIssues,
    ownerAlerts: ownerAlerts.map((a) => ({ code: a.error!, at: a.at })),
  };
}

export async function lowStockRows() {
  return db
    .select({ id: productVariants.id, sku: productVariants.sku, stock: productVariants.stock, threshold: productVariants.lowStockThreshold, productId: products.id, productName: products.name })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(ne(products.status, "archived"), lte(productVariants.stock, productVariants.lowStockThreshold)))
    .orderBy(asc(productVariants.stock), asc(products.name));
}

/* ---------- Orders ---------- */

export async function listAdminOrders(limit = 500) {
  return db
    .select({
      id: orders.id,
      status: orders.status,
      email: orders.email,
      phone: orders.phone,
      address: orders.shippingAddress,
      totalMnt: orders.totalMnt,
      refundedMnt: orders.refundedMnt,
      createdAt: orders.createdAt,
      items: sql<number>`(select coalesce(sum(oi.qty), 0)::int from order_items oi where oi.order_id = "orders"."id")`,
    })
    .from(orders)
    .orderBy(desc(orders.createdAt))
    .limit(limit);
}
export type AdminOrderRow = Awaited<ReturnType<typeof listAdminOrders>>[number];

export async function getAdminOrder(id: number) {
  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  if (!order) return null;
  const [items, events, pays, refundRows, receipts, emails] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.id)),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, id)).orderBy(asc(orderEvents.createdAt), asc(orderEvents.id)),
    db
      .select({ id: payments.id, invoiceId: payments.invoiceId, status: payments.status, amountMnt: payments.amountMnt, paidAt: payments.paidAt, createdAt: payments.createdAt, error: payments.error })
      .from(payments)
      .where(eq(payments.orderId, id))
      .orderBy(asc(payments.id)),
    db.select().from(refunds).where(eq(refunds.orderId, id)).orderBy(asc(refunds.createdAt)),
    // lottery / qr_data are never stored (Verify.MN rule), so they aren't selected either.
    db
      .select({ id: ebarimtReceipts.id, status: ebarimtReceipts.status, ddtd: ebarimtReceipts.ddtd, amountMnt: ebarimtReceipts.amountMnt, vatMnt: ebarimtReceipts.vatMnt, error: ebarimtReceipts.error, attempts: ebarimtReceipts.attempts, issuedAt: ebarimtReceipts.issuedAt, returnedAt: ebarimtReceipts.returnedAt })
      .from(ebarimtReceipts)
      .where(eq(ebarimtReceipts.orderId, id))
      .orderBy(asc(ebarimtReceipts.id)),
    db
      .select({ id: emailMessages.id, kind: emailMessages.kind, status: emailMessages.status, error: emailMessages.error, attempts: emailMessages.attempts, at: emailMessages.updatedAt })
      .from(emailMessages)
      .where(and(eq(emailMessages.orderId, id), sql`${emailMessages.kind} not like 'admin-%'`))
      .orderBy(asc(emailMessages.id)),
  ]);
  return { ...order, items, events, payments: pays, refunds: refundRows, receipts, emails };
}
export type AdminOrder = NonNullable<Awaited<ReturnType<typeof getAdminOrder>>>;

/* ---------- Products & inventory ---------- */

export async function listAdminProducts() {
  return db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      status: products.status,
      category: categories.name,
      image: firstImage,
      variants: sql<number>`(select count(*)::int from product_variants v where v.product_id = "products"."id")`,
      stock: sql<number>`(select coalesce(sum(v.stock), 0)::int from product_variants v where v.product_id = "products"."id")`,
      minPrice: sql<number | null>`(select min(v.price_mnt) from product_variants v where v.product_id = "products"."id")`,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .orderBy(asc(products.position), asc(products.id));
}
export type AdminProductRow = Awaited<ReturnType<typeof listAdminProducts>>[number];

export async function getProductForEdit(id: number) {
  const [p] = await db.select().from(products).where(eq(products.id, id));
  if (!p) return null;
  const [variants, media] = await Promise.all([
    db.select().from(productVariants).where(eq(productVariants.productId, id)).orderBy(asc(productVariants.position), asc(productVariants.id)),
    db.select().from(productMedia).where(eq(productMedia.productId, id)).orderBy(asc(productMedia.type), asc(productMedia.position)),
  ]);
  return { ...p, searchTsv: undefined, variants, media };
}
export type EditableProduct = NonNullable<Awaited<ReturnType<typeof getProductForEdit>>>;

export const listCategories = () => db.select({ id: categories.id, name: categories.name, slug: categories.slug }).from(categories).orderBy(asc(categories.position));

export async function listInventory() {
  return db
    .select({
      id: productVariants.id,
      sku: productVariants.sku,
      color: productVariants.color,
      size: productVariants.size,
      stock: productVariants.stock,
      threshold: productVariants.lowStockThreshold,
      productId: products.id,
      productName: products.name,
      productStatus: products.status,
      image: firstImage,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(ne(products.status, "archived"))
    .orderBy(asc(products.name), asc(productVariants.position));
}
export type InventoryRow = Awaited<ReturnType<typeof listInventory>>[number];
