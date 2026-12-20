// Deterministic seed shared by scripts/seed.ts (Neon) and scripts/verify-seed.ts (in-memory PGlite).
// Same anchor date => byte-identical data: every timestamp derives from the anchor, randomness from a fixed PRNG.
// Plain Node (type stripping): explicit .ts paths, no "@/" aliases.
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as s from "../src/db/schema.ts";
import {
  categories,
  customers,
  districts,
  otherOrders,
  ownerAddress,
  ownerOrders,
  products,
  reviewAuthors,
  reviewTemplates,
} from "../src/db/seed-data.ts";

type Db = PgDatabase<PgQueryResultHKT, typeof s>;
type Status = s.OrderStatus;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// Mirrors src/lib/constants.ts (kept local: plain Node cannot resolve that module's imports).
const FREE_SHIPPING_MNT = 300_000;
const SHIPPING_MNT = { standard: 7_000, express: 15_000 } as const;
const CARRIER = "Maison хүргэлт";

export const APP_TABLES = [
  "categories", "products", "product_variants", "product_media", "carts", "cart_items", "wishlist_items",
  "orders", "order_items", "order_events", "payments", "payment_events", "refunds", "ebarimt_receipts",
  "reviews", "ai_usage", "rate_limits", "mock_invoices",
] as const;

/** Prices include 10% VAT: the VAT part of a VAT-inclusive amount. */
const vatOf = (total: number) => Math.round((total * 10) / 110);

export async function seedDatabase(db: Db, opts: { anchor: Date; reset: boolean }) {
  const now = opts.anchor.getTime();

  // Deterministic PRNG (mulberry32).
  let state = 42;
  const rand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(s.products);
  if (count > 0 && !opts.reset) {
    throw new Error(`Database already has ${count} products. Re-run with --reset to wipe app data (never touches neon_auth).`);
  }
  await db.execute(sql.raw(`truncate ${APP_TABLES.join(", ")} restart identity cascade`));

  /* ---------- Catalog ---------- */
  const catRows = await db
    .insert(s.categories)
    .values(categories.map((c, i) => ({ slug: c.slug, name: c.name, description: c.blurb, imageUrl: c.image, position: i })))
    .returning();
  const catId = new Map(catRows.map((c) => [c.slug, c.id]));

  const productRows = await db
    .insert(s.products)
    .values(
      products.map((p, i) => {
        const created = new Date(now - (p.isNew ? 10 + i : 120 - i) * DAY);
        return {
          slug: p.slug,
          name: p.name,
          description: p.description,
          highlights: p.highlights,
          categoryId: catId.get(p.category)!,
          brand: "Maison Studio",
          tags: [...(p.isNew ? ["new-arrival"] : []), ...(p.compareAtMnt ? ["sale"] : [])],
          specs: p.specs,
          colors: p.colors ?? [],
          status: "active" as const,
          position: i,
          createdAt: created,
          updatedAt: created,
        };
      }),
    )
    .returning({ id: s.products.id, slug: s.products.slug });
  const productId = new Map(productRows.map((p) => [p.slug, p.id]));

  // One variant per color × size; stock is spread across them, sold-out sizes get 0.
  const variantRows = await db
    .insert(s.productVariants)
    .values(
      products.flatMap((p) => {
        const colors = p.colors?.map((c) => c.name) ?? [null];
        const sizes = p.sizes ?? [null];
        const combos = colors.flatMap((color) => sizes.map((size) => ({ color, size })));
        const initials = p.slug.split("-").map((w) => w[0]).join("").toUpperCase();
        return combos.map(({ color, size }, i) => ({
          productId: productId.get(p.slug)!,
          sku: [initials, color?.slice(0, 3).toUpperCase(), size].filter(Boolean).join("-"),
          color,
          size,
          priceMnt: p.priceMnt,
          compareAtMnt: p.compareAtMnt ?? null,
          stock: size && p.soldOutSizes?.includes(size) ? 0 : Math.max(1, Math.round(p.stock / combos.length) + ((i * 3) % 4) - 1),
          position: i,
        }));
      }),
    )
    .returning();
  const variantFor = (slug: string, options?: string) => {
    const [a, b] = options?.split(" · ") ?? [];
    const pid = productId.get(slug)!;
    const vs = variantRows.filter((v) => v.productId === pid);
    return vs.find((v) => (v.color ?? undefined) === a && (v.size ?? undefined) === b) ?? vs.find((v) => v.color === a || v.size === a) ?? vs[0];
  };

  await db.insert(s.productMedia).values(
    products.flatMap((p) => p.gallery.map((url, i) => ({ productId: productId.get(p.slug)!, url, alt: p.name, position: i }))),
  );

  /* ---------- Reviews (then denormalize the rating onto products) ---------- */
  const reviewValues = products.flatMap((p, pi) =>
    Array.from({ length: 3 + (pi % 4) }, (_, i) => {
      const t = reviewTemplates[(pi + i) % reviewTemplates.length];
      return {
        productId: productId.get(p.slug)!,
        authorName: reviewAuthors[(pi * 3 + i) % reviewAuthors.length],
        rating: rand() < 0.75 ? 5 : rand() < 0.8 ? 4 : 3,
        title: t.title,
        body: t.body,
        createdAt: new Date(now - (1 + Math.floor(rand() * 120)) * DAY),
      };
    }),
  );
  await db.insert(s.reviews).values(reviewValues);
  await db.execute(sql`update products p set rating_avg = r.avg, rating_count = r.n
    from (select product_id, round(avg(rating)::numeric, 1)::real as avg, count(*)::int as n from reviews group by product_id) r
    where r.product_id = p.id`);

  /* ---------- Orders ---------- */
  const ownerResult = await db.execute(sql`select id, name, email from neon_auth."user" order by (role = 'admin') desc nulls last, id limit 1`);
  const owner = (ownerResult as unknown as { rows: { id: string; name: string; email: string }[] }).rows[0];

  type Line = { slug: string; qty: number; options?: string };
  type Draft = {
    at: number;
    status: Status;
    userId: string | null;
    email: string;
    address: s.Address;
    lines: Line[];
    express?: boolean;
    partialRefund?: string;
  };
  const drafts: Draft[] = [];
  const toLines = (ls: [string, number, string?][]) => ls.map(([slug, qty, options]) => ({ slug, qty, options }));
  const phone = () => `${pick(["88", "89", "94", "95", "99"])}${String(Math.floor(rand() * 1e6)).padStart(6, "0")}`;

  if (owner) {
    for (const o of ownerOrders) {
      drafts.push({
        at: now - o.daysAgo * DAY + 10 * HOUR,
        status: o.status,
        userId: owner.id,
        email: owner.email,
        address: { name: owner.name, phone: "99000000", ...ownerAddress },
        lines: toLines(o.lines),
      });
    }
  } else console.warn("No Neon Auth user yet: skipping the owner's orders. Sign up once, then re-seed with --reset.");

  for (const o of otherOrders) {
    drafts.push({
      at: now - o.daysAgo * DAY + o.hour * HOUR,
      status: o.status,
      userId: null,
      email: o.email,
      address: { name: o.name, phone: o.phone, city: "Улаанбаатар", district: o.district, khoroo: `${1 + (o.hour % 20)}-р хороо`, line1: `${10 + o.hour}-р байр, ${o.daysAgo + 20} тоот` },
      lines: toLines(o.lines),
      partialRefund: o.partialRefund,
    });
  }

  // History behind the dashboard: ~2–4 orders a day for 90 days, busier on weekends.
  // Status depends on age so that every event timestamp stays before the anchor.
  const sellable = products.filter((p) => p.slug !== "terra-vase-trio");
  for (let daysAgo = 90; daysAgo >= 1; daysAgo--) {
    const dayStart = now - daysAgo * DAY;
    const weekend = [0, 6].includes(new Date(dayStart).getUTCDay());
    const n = Math.round((1.5 + rand() * 2.5) * (weekend ? 1.3 : 1));
    for (let k = 0; k < n; k++) {
      const [name, handle] = pick(customers);
      const lines = Array.from({ length: 1 + Math.floor(rand() * rand() * 3) }, () => {
        const p = pick(sellable);
        const color = p.colors ? pick(p.colors).name : undefined;
        const size = p.sizes ? pick(p.sizes.filter((x) => !p.soldOutSizes?.includes(x))) : undefined;
        return { slug: p.slug, qty: rand() < 0.85 ? 1 : 2, options: [color, size].filter(Boolean).join(" · ") || undefined };
      });
      const r = rand();
      const status: Status =
        daysAgo > 7 ? (r < 0.04 ? "refunded" : r < 0.07 ? "cancelled" : "delivered")
        : daysAgo > 3 ? (r < 0.5 ? "delivered" : "shipped")
        : daysAgo > 1 ? (r < 0.5 ? "shipped" : "processing")
        : r < 0.5 ? "processing" : "paid";
      const district = pick(districts);
      drafts.push({
        at: dayStart + Math.floor(rand() * 20 * HOUR),
        status,
        userId: null,
        email: `${handle}@example.com`,
        address: { name, phone: phone(), city: "Улаанбаатар", district, khoroo: `${1 + Math.floor(rand() * 20)}-р хороо`, line1: `${1 + Math.floor(rand() * 60)}-р байр, ${1 + Math.floor(rand() * 120)} тоот` },
        lines,
        express: rand() < 0.15,
      });
    }
  }
  drafts.sort((a, b) => a.at - b.at); // ids grow with time

  // Every flow obeys the order state machine: paid is reached only from pending; cancelled only from pending.
  const FLOW: Record<Status, Status[]> = {
    pending: ["pending"],
    paid: ["pending", "paid"],
    processing: ["pending", "paid", "processing"],
    shipped: ["pending", "paid", "processing", "shipped"],
    delivered: ["pending", "paid", "processing", "shipped", "delivered"],
    cancelled: ["pending", "cancelled"],
    refunded: ["pending", "paid", "processing", "refunded"],
    partially_refunded: ["pending", "paid", "processing", "shipped", "delivered", "partially_refunded"],
  };
  const ACTOR: Record<Status, string> = {
    pending: "Хэрэглэгч",
    paid: "QPay",
    processing: "Дэлгүүр",
    shipped: "Дэлгүүр",
    delivered: "Жолооч",
    cancelled: "Систем",
    refunded: "Дэлгүүр",
    partially_refunded: "Дэлгүүр",
  };
  const NOTE: Partial<Record<Status, string>> = {
    cancelled: "Төлбөрийн хугацаа дууссан, нөөц суллагдсан",
    refunded: "Илгээхээс өмнө хэрэглэгчийн хүсэлтээр цуцалж, мөнгийг буцаасан",
    partially_refunded: "Нэг барааг буцааж, мөнгийг шилжүүлсэн",
  };
  // Minutes after the order was placed at which each status is reached (cancelled = the 30-minute hold expiring).
  const OFFSET_MIN: Record<Status, number> = {
    pending: 0,
    paid: 3,
    cancelled: 30,
    processing: 5 * 60,
    shipped: 26 * 60,
    delivered: 50 * 60,
    refunded: 52 * 60,
    partially_refunded: 54 * 60,
  };

  const built = drafts.map((d, di) => {
    const items = d.lines.map((l) => {
      const v = variantFor(l.slug, l.options);
      const p = products.find((x) => x.slug === l.slug)!;
      const image = p.colors?.find((c) => c.name === v.color)?.image ?? p.gallery[0];
      return { productId: v.productId, variantId: v.id, name: p.name, sku: v.sku, options: l.options ?? null, imageUrl: image, unitPriceMnt: v.priceMnt, qty: l.qty };
    });
    const subtotal = items.reduce((sum, it) => sum + it.unitPriceMnt * it.qty, 0);
    const method = d.express ? "express" : "standard";
    const shipping = !d.express && subtotal >= FREE_SHIPPING_MNT ? 0 : SHIPPING_MNT[method];
    const total = subtotal + shipping;
    const flow = FLOW[d.status];
    const events = flow.map((st) => ({
      status: st,
      note: NOTE[st] ?? (st === "shipped" ? `${CARRIER} · жолооч замд гарсан` : null),
      actor: ACTOR[st],
      createdAt: new Date(d.at + OFFSET_MIN[st] * MIN),
    }));
    const last = events.at(-1)!.createdAt;
    if (last.getTime() > now) throw new Error(`seed bug: order draft ${di} has an event after the anchor`);

    const refundLine = d.partialRefund ? items.find((it) => it.productId === productId.get(d.partialRefund!)) : undefined;
    const refunded = d.status === "refunded" ? total : refundLine ? refundLine.unitPriceMnt * refundLine.qty : 0;
    const reachedPaid = flow.includes("paid");
    const shipped = flow.includes("shipped");
    const trackingNumber = shipped ? `MH${String(Math.floor(rand() * 1e8)).padStart(8, "0")}` : null;
    const paidAt = reachedPaid ? events[1].createdAt : null;

    return {
      order: {
        userId: d.userId,
        email: d.email,
        phone: d.address.phone,
        status: d.status,
        subtotalMnt: subtotal,
        shippingMnt: shipping,
        taxMnt: vatOf(total),
        discountMnt: 0,
        totalMnt: total,
        refundedMnt: refunded,
        shippingMethod: method as s.ShippingMethod,
        shippingAddress: d.address,
        paymentMethod: "QPay",
        carrier: shipped ? CARRIER : null,
        trackingNumber,
        holdExpiresAt: new Date(d.at + 30 * MIN),
        confirmationEmailSentAt: paidAt,
        createdAt: new Date(d.at),
        updatedAt: last,
      },
      items,
      events,
      payment: {
        amountMnt: total,
        status: (reachedPaid ? "paid" : "expired") as s.PaymentStatus,
        expiresAt: new Date(d.at + DAY),
        paidAt,
        createdAt: new Date(d.at),
        updatedAt: paidAt ?? new Date(d.at + DAY),
      },
      refund: refunded > 0 ? { amountMnt: refunded, reason: NOTE[d.status]!, createdAt: last } : null,
    };
  });

  const orderRows = await db.insert(s.orders).values(built.map((b) => b.order)).returning({ id: s.orders.id, createdAt: s.orders.createdAt });
  orderRows.forEach((r, i) => {
    if (r.createdAt.getTime() !== built[i].order.createdAt.getTime()) throw new Error("RETURNING order mismatch"); // guards the id mapping
  });
  const oid = (i: number) => orderRows[i].id;
  await db.insert(s.orderItems).values(built.flatMap((b, i) => b.items.map((it) => ({ ...it, orderId: oid(i) }))));
  await db.insert(s.orderEvents).values(built.flatMap((b, i) => b.events.map((e) => ({ ...e, orderId: oid(i) }))));
  await db.insert(s.payments).values(built.map((b, i) => ({ ...b.payment, orderId: oid(i), invoiceId: `SEED-INV-${oid(i)}`, idempotencyKey: `seed-order-${oid(i)}-1` })));
  const refundValues = built.flatMap((b, i) => (b.refund ? [{ ...b.refund, orderId: oid(i), bankReference: `SEED-REF-${oid(i)}` }] : []));
  if (refundValues.length) await db.insert(s.refunds).values(refundValues);

  return {
    categories: catRows.length,
    products: productRows.length,
    variants: variantRows.length,
    reviews: reviewValues.length,
    orders: orderRows.length,
    refunds: refundValues.length,
    ownerEmail: owner?.email ?? null,
  };
}

/** Order-independent fingerprint of every app table (used to prove the seed is deterministic). */
export async function fingerprint(db: Db) {
  const out: Record<string, string> = {};
  for (const table of APP_TABLES) {
    const res = await db.execute(sql.raw(`select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as h, count(*)::int as n from ${table} t`));
    const row = (res as unknown as { rows: { h: string; n: number }[] }).rows[0];
    out[table] = `${row.n}:${row.h}`;
  }
  return out;
}

/** Start of the given UB calendar day (UTC+8), or of today. */
export function anchorFrom(arg?: string) {
  const day = arg ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ulaanbaatar" }).format(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`--anchor must be YYYY-MM-DD, got "${day}"`);
  return new Date(`${day}T00:00:00+08:00`);
}
