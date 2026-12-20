import { sql, type SQL } from "drizzle-orm";
import {
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Money is whole tögrög (integer MNT) everywhere; sums are computed as bigint in SQL.
// No "@/" aliases or relative app imports here: scripts run this file with plain Node.

// Neon Auth owns this table. Declared only so app tables can reference it; drizzle.config.ts limits
// migrations to the public schema and we never create or alter it.
export const authUsers = pgSchema("neon_auth").table("user", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role"),
});

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const ts = (name: string) => timestamp(name, { withTimezone: true });
const timestamps = {
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
};
const inList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "));

/* ---------- Enumerations (text + CHECK, like the reference repo) ---------- */

export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export const ORDER_STATUSES = [
  "pending",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
  "partially_refunded",
] as const;
export const PAYMENT_STATUSES = [
  "creating",
  "open",
  "paid",
  "expired",
  "create_failed",
  "amount_mismatch",
  "paid_needs_refund",
] as const;
export const PAYMENT_EVENT_SOURCES = ["create", "callback", "poll", "cron", "admin"] as const;
export const EBARIMT_STATUSES = ["pending", "issued", "unknown", "failed", "returned"] as const;
export const SHIPPING_METHODS = ["standard", "express"] as const;
export const RECEIPT_TYPES = ["citizen", "organization"] as const;

export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type PaymentEventSource = (typeof PAYMENT_EVENT_SOURCES)[number];
export type EbarimtStatus = (typeof EBARIMT_STATUSES)[number];
export type ShippingMethod = (typeof SHIPPING_METHODS)[number];
export type ReceiptType = (typeof RECEIPT_TYPES)[number];
export type Color = { name: string; hex: string; image?: string };
/** Mongolian address: аймаг/хот → дүүрэг/сум → хороо/баг → дэлгэрэнгүй. */
export type Address = { name: string; phone: string; city: string; district: string; khoroo: string; line1: string; note?: string };
export type QpayUrl = { name: string; logo: string; link: string };

/* ---------- Catalog ---------- */

export const categories = pgTable("categories", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url").notNull(),
  position: integer("position").notNull().default(0),
});

export const products = pgTable(
  "products",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    highlights: text("highlights").array().notNull().default(sql`'{}'`),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    brand: text("brand").notNull().default(""),
    tags: text("tags").array().notNull().default(sql`'{}'`),
    specs: jsonb("specs").$type<[string, string][]>().notNull().default([]),
    colors: jsonb("colors").$type<Color[]>().notNull().default([]),
    status: text("status").$type<ProductStatus>().notNull().default("draft"),
    position: integer("position").notNull().default(0),
    ratingAvg: real("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    // 'simple' config: no English stemming, works for Mongolian Cyrillic. Fuzzy matches use pg_trgm (name_trgm_idx).
    searchTsv: tsvector("search_tsv")
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`setweight(to_tsvector('simple', ${products.name}), 'A') || setweight(to_tsvector('simple', ${products.description}), 'B') || setweight(to_tsvector('simple', ${products.brand}), 'C')`,
      ),
    ...timestamps,
  },
  (t) => [
    index("products_search_idx").using("gin", t.searchTsv),
    index("products_name_trgm_idx").using("gin", t.name.op("gin_trgm_ops")),
    index("products_category_idx").on(t.categoryId),
    check("products_status_check", sql`${t.status} in (${inList(PRODUCT_STATUSES)})`),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull().unique(),
    color: text("color"),
    size: text("size"),
    priceMnt: integer("price_mnt").notNull(),
    compareAtMnt: integer("compare_at_mnt"),
    stock: integer("stock").notNull().default(0),
    lowStockThreshold: integer("low_stock_threshold").notNull().default(5),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    index("variants_product_idx").on(t.productId),
    // NULLS NOT DISTINCT: a product cannot have two variants with the same color+size (incl. both empty).
    unique("variants_product_color_size_unique").on(t.productId, t.color, t.size).nullsNotDistinct(),
    check("variants_stock_check", sql`${t.stock} >= 0`),
    check("variants_price_check", sql`${t.priceMnt} >= 0`),
  ],
);

export const productMedia = pgTable(
  "product_media",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    type: text("type").$type<"image" | "video">().notNull().default("image"),
    url: text("url").notNull(),
    alt: text("alt").notNull().default(""),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("media_product_idx").on(t.productId), check("media_type_check", sql`${t.type} in ('image', 'video')`)],
);

/* ---------- Cart & wishlist ---------- */

// A guest cart has no user and is found only through the httpOnly cart_id cookie.
export const carts = pgTable("carts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .unique()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const cartItems = pgTable(
  "cart_items",
  {
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: integer("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    qty: integer("qty").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.cartId, t.variantId] }), check("cart_items_qty_check", sql`${t.qty} between 1 and 99`)],
);

export const wishlistItems = pgTable(
  "wishlist_items",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

/* ---------- Orders ---------- */

// Customer-facing number is `ORD-<id>`; ids start at 1001.
// Prices include VAT (ASSUMPTION B3): tax_mnt is the VAT already contained in total_mnt, never added on top.
export const orders = pgTable(
  "orders",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity({ startWith: 1001 }),
    userId: uuid("user_id").references(() => authUsers.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    phone: text("phone"),
    status: text("status").$type<OrderStatus>().notNull().default("pending"),
    subtotalMnt: integer("subtotal_mnt").notNull(),
    shippingMnt: integer("shipping_mnt").notNull().default(0),
    taxMnt: integer("tax_mnt").notNull().default(0),
    discountMnt: integer("discount_mnt").notNull().default(0),
    totalMnt: integer("total_mnt").notNull(),
    refundedMnt: integer("refunded_mnt").notNull().default(0),
    currency: text("currency").notNull().default("mnt"),
    shippingMethod: text("shipping_method").$type<ShippingMethod>().notNull().default("standard"),
    shippingAddress: jsonb("shipping_address").$type<Address>(),
    paymentMethod: text("payment_method"),
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    /** Hash of the priced cart lines; one live pending order per user+cart (double-submit guard). */
    cartHash: text("cart_hash"),
    /** Stock is reserved until this time; afterwards the order is cancelled and stock released. */
    holdExpiresAt: ts("hold_expires_at"),
    receiptType: text("receipt_type").$type<ReceiptType>().notNull().default("citizen"),
    receiptConsumerNo: text("receipt_consumer_no"),
    receiptCustomerRegNo: text("receipt_customer_reg_no"),
    confirmationEmailSentAt: ts("confirmation_email_sent_at"),
    ...timestamps,
  },
  (t) => [
    index("orders_user_created_idx").on(t.userId, t.createdAt),
    index("orders_created_idx").on(t.createdAt),
    index("orders_pending_hold_idx").on(t.holdExpiresAt).where(sql`${t.status} = 'pending'`),
    uniqueIndex("orders_pending_cart_unique").on(t.userId, t.cartHash).where(sql`${t.status} = 'pending'`),
    check("orders_status_check", sql`${t.status} in (${inList(ORDER_STATUSES)})`),
    check("orders_shipping_method_check", sql`${t.shippingMethod} in (${inList(SHIPPING_METHODS)})`),
    check("orders_receipt_type_check", sql`${t.receiptType} in (${inList(RECEIPT_TYPES)})`),
    check("orders_receipt_reg_no_check", sql`${t.receiptType} <> 'organization' or ${t.receiptCustomerRegNo} ~ '^[0-9]{7}$'`),
    check("orders_receipt_consumer_no_check", sql`${t.receiptConsumerNo} is null or ${t.receiptConsumerNo} ~ '^[0-9]{8}$'`),
    check("orders_amounts_check", sql`${t.totalMnt} >= 0 and ${t.refundedMnt} between 0 and ${t.totalMnt}`),
  ],
);

// Snapshot of what was bought, so later product edits never rewrite order history.
export const orderItems = pgTable(
  "order_items",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    sku: text("sku").notNull(),
    options: text("options"),
    imageUrl: text("image_url").notNull(),
    unitPriceMnt: integer("unit_price_mnt").notNull(),
    qty: integer("qty").notNull(),
    restockedQty: integer("restocked_qty").notNull().default(0),
  },
  (t) => [
    index("order_items_order_idx").on(t.orderId),
    index("order_items_product_idx").on(t.productId),
    check("order_items_qty_check", sql`${t.qty} > 0 and ${t.restockedQty} between 0 and ${t.qty}`),
  ],
);

// Drives the customer timeline and the admin activity log. Only real, completed actions are logged.
export const orderEvents = pgTable(
  "order_events",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").$type<OrderStatus>().notNull(),
    note: text("note"),
    actor: text("actor").notNull().default("System"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId)],
);

/* ---------- Payments (Verify.MN QPay) ---------- */

export const payments = pgTable(
  "payments",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id),
    /** Null while the invoice is being created at Verify.MN. */
    invoiceId: text("invoice_id").unique(),
    /** `order-<orderId>-<attempt>`; reused verbatim on retries so Verify.MN never creates a second invoice. */
    idempotencyKey: text("idempotency_key").notNull().unique(),
    amountMnt: integer("amount_mnt").notNull(),
    status: text("status").$type<PaymentStatus>().notNull().default("creating"),
    qrText: text("qr_text"),
    qrImage: text("qr_image"),
    urls: jsonb("urls").$type<QpayUrl[]>(),
    expiresAt: ts("expires_at"),
    paidAt: ts("paid_at"),
    /** Throttle: at most one Verify.MN status call per invoice per 3 seconds. */
    lastCheckedAt: ts("last_checked_at"),
    error: text("error"),
    ...timestamps,
  },
  (t) => [
    index("payments_order_idx").on(t.orderId),
    index("payments_open_idx").on(t.expiresAt).where(sql`${t.status} = 'open'`),
    // At most one live (creating|open) invoice per order.
    uniqueIndex("payments_one_live_per_order").on(t.orderId).where(sql`${t.status} in ('creating', 'open')`),
    check("payments_status_check", sql`${t.status} in (${inList(PAYMENT_STATUSES)})`),
    check("payments_amount_check", sql`${t.amountMnt} between 100 and 100000000`),
  ],
);

// Audit + failure log for callbacks, polling and the reconcile cron (replaces stripe_events).
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    paymentId: integer("payment_id").references(() => payments.id),
    invoiceId: text("invoice_id"),
    orderId: integer("order_id"),
    source: text("source").$type<PaymentEventSource>().notNull(),
    type: text("type").notNull(),
    processedAt: ts("processed_at").notNull().defaultNow(),
    error: text("error"),
  },
  (t) => [
    index("payment_events_invoice_idx").on(t.invoiceId),
    index("payment_events_errors_idx").on(t.processedAt).where(sql`${t.error} is not null`),
    check("payment_events_source_check", sql`${t.source} in (${inList(PAYMENT_EVENT_SOURCES)})`),
  ],
);

// Manual refunds: the admin transfers money through the bank first, then records it here.
// Customer bank details are never stored (ASSUMPTION C4).
export const refunds = pgTable(
  "refunds",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id),
    amountMnt: integer("amount_mnt").notNull(),
    reason: text("reason").notNull(),
    method: text("method").notNull().default("bank_transfer"),
    bankReference: text("bank_reference").notNull().unique(),
    createdBy: uuid("created_by").references(() => authUsers.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("refunds_order_idx").on(t.orderId), check("refunds_amount_check", sql`${t.amountMnt} > 0`)],
);

// eBarimt receipts. lottery/qr_data come back only in the first response and Verify.MN's rules forbid storing them:
// they go straight to the customer (phase 9 email). The columns stay null; kept only to avoid a migration.
export const ebarimtReceipts = pgTable(
  "ebarimt_receipts",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    ddtd: text("ddtd").unique(),
    status: text("status").$type<EbarimtStatus>().notNull().default("pending"),
    amountMnt: integer("amount_mnt").notNull(),
    vatMnt: integer("vat_mnt"),
    lottery: text("lottery"),
    qrData: text("qr_data"),
    receiptType: text("receipt_type").$type<ReceiptType>().notNull().default("citizen"),
    customerRegNo: text("customer_reg_no"),
    consumerNo: text("consumer_no"),
    attempts: integer("attempts").notNull().default(0),
    issuedAt: ts("issued_at"),
    returnedAt: ts("returned_at"),
    error: text("error"),
    ...timestamps,
  },
  (t) => [
    index("ebarimt_order_idx").on(t.orderId),
    index("ebarimt_retry_idx").on(t.updatedAt).where(sql`${t.status} in ('pending', 'unknown')`),
    check("ebarimt_status_check", sql`${t.status} in (${inList(EBARIMT_STATUSES)})`),
  ],
);

/* ---------- Reviews, AI quota, rate limits ---------- */

// author_name is a display snapshot ("Бат-Эрдэнэ Д."); user_id is null for seeded reviews.
export const reviews = pgTable(
  "reviews",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => authUsers.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull(),
    rating: integer("rating").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("reviews_user_product_unique").on(t.userId, t.productId),
    index("reviews_product_idx").on(t.productId),
    check("reviews_rating_check", sql`${t.rating} between 1 and 5`),
  ],
);

// Free AI messages per Fingerprint visitor per day.
export const aiUsage = pgTable(
  "ai_usage",
  {
    visitorId: text("visitor_id").notNull(),
    feature: text("feature").notNull(),
    day: date("day").notNull().defaultNow(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.visitorId, t.feature, t.day] })],
);

// Fixed-window rate limits in Postgres (ASSUMPTION T1): checkout, payment status polling.
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: ts("window_start").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

// Outgoing email (phase 9). `key` makes each message happen once (also sent to Resend as Idempotency-Key);
// failed ones are retried by the cron. Only the recipient address, kind and outcome are kept — never the body.
export const EMAIL_STATUSES = ["pending", "sent", "failed", "skipped"] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];
export const emailMessages = pgTable(
  "email_messages",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    key: text("key").notNull().unique(),
    kind: text("kind").notNull(),
    orderId: integer("order_id").references(() => orders.id, { onDelete: "set null" }),
    to: text("to").notNull(),
    status: text("status").$type<EmailStatus>().notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    providerId: text("provider_id"),
    error: text("error"),
    sentAt: ts("sent_at"),
    ...timestamps,
  },
  (t) => [
    index("email_messages_order_idx").on(t.orderId),
    index("email_messages_retry_idx").on(t.updatedAt).where(sql`${t.status} in ('pending', 'failed')`),
    check("email_messages_status_check", sql`${t.status} in (${inList(EMAIL_STATUSES)})`),
  ],
);

// Invoices of the local Verify.MN mock (VERIFY_MN_MODE=mock, never in production).
export const mockInvoices = pgTable("mock_invoices", {
  invoiceId: text("invoice_id").primaryKey(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  amountMnt: integer("amount_mnt").notNull(),
  description: text("description").notNull(),
  callbackUrl: text("callback_url"),
  status: text("status").notNull().default("OPEN"),
  createdAt: ts("created_at").notNull().defaultNow(),
  expiresAt: ts("expires_at").notNull(),
  paidAt: ts("paid_at"),
});
