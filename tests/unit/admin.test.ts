// Phase 6 mandatory tests (Implementation Plan phase 6.8): fulfilment transitions, refunds, eBarimt, product save, CSV.
// Real migrations on PGlite; Verify.MN eBarimt is an in-memory fake that can answer RESULT_UNKNOWN or conflict.
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import type { AppDb } from "@/db/types";
import type { ProductInput } from "@/lib/admin-product";
import { ordersCsv, qpayFeeEstimate } from "@/lib/orders-csv";
import { VerifyError, type VerifyErrorCode } from "@/lib/verifymn/errors";
import type { CreatedReceipt, CreateReceiptBody, VerifyClient } from "@/lib/verifymn/types";
import { recordRefund, updateFulfillment, type RefundInput } from "@/server/admin-orders";
import { saveProductCore } from "@/server/admin-products";
import { issueReceipt, reissueAfterRefund, retryReceipts, settleReceipt, type EbarimtDeps } from "@/server/ebarimt";

const ADMIN = "00000000-0000-4000-8000-0000000000ad";

const client = new PGlite({ extensions: { pg_trgm } });
const db = drizzle({ client, schema: s }) as unknown as AppDb;
const q = async <T>(text: string, params: unknown[] = []) => (await client.query<T>(text, params)).rows;

/* ---------- Fake Verify.MN eBarimt ---------- */

class FakeReceipts implements VerifyClient {
  readonly mode = "mock" as const;
  calls: { key: string; body: string }[] = [];
  cancels: string[] = [];
  receipts = new Map<string, { body: string; ddtd: string; returned: boolean }>();
  /** The next N create calls fail with this code (after Verify.MN may or may not have issued). */
  fail: { n: number; code: VerifyErrorCode; issueAnyway?: boolean; details?: Record<string, unknown> } = { n: 0, code: "RESULT_UNKNOWN" };

  async createInvoice(): Promise<never> {
    throw new Error("not used");
  }
  async getInvoice(): Promise<never> {
    throw new Error("not used");
  }
  async createReceipt(key: string, body: CreateReceiptBody): Promise<CreatedReceipt> {
    const json = JSON.stringify(body);
    this.calls.push({ key, body: json });
    const items = body.items?.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
    if (items !== undefined && items !== body.amount) throw new VerifyError("VALIDATION_FAILED", "items sum ≠ amount", 400);
    const prior = this.receipts.get(key);
    if (prior && prior.body !== json) throw new VerifyError("IDEMPOTENCY_CONFLICT", "body differs", 422);
    let first = false;
    if (!prior) {
      this.receipts.set(key, { body: json, ddtd: `DDTD-${this.receipts.size + 1}`, returned: false });
      first = true;
    }
    if (this.fail.n > 0) {
      this.fail.n--;
      if (!this.fail.issueAnyway && first) this.receipts.delete(key);
      throw new VerifyError(this.fail.code, "fake failure", this.fail.code === "IDEMPOTENCY_CONFLICT" ? 422 : 502, this.fail.details);
    }
    const r = this.receipts.get(key)!;
    // Replays: lottery / QR are only in the first response (Verify.MN rule).
    return { ddtd: r.ddtd, status: "ISSUED", amount: body.amount, vat: Math.round(body.amount / 11), lottery: first ? "AB 12345678" : null, qrData: first ? "QR-DATA" : null, date: new Date().toISOString() };
  }
  async cancelReceipt(ddtd: string) {
    this.cancels.push(ddtd);
    const r = [...this.receipts.values()].find((x) => x.ddtd === ddtd);
    if (!r) throw new VerifyError("NOT_FOUND", "nope", 404);
    if (r.returned) throw new VerifyError("ALREADY_RETURNED", "already", 409);
    r.returned = true;
    return { ddtd, status: "RETURNED" as const };
  }
}

let fake: FakeReceipts;
let delivered: { orderId: number; lottery: string | null; qrData: string | null; ddtd: string | null; amountMnt: number }[];
let deps: EbarimtDeps;
let cat: number, product: number, vA: number, vB: number;

beforeAll(async () => {
  await client.exec(`create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, name text not null, email text not null, role text);
    insert into neon_auth."user" values ('${ADMIN}', 'Admin', 'admin@example.com', 'admin');`);
  await migrate(drizzle({ client, schema: s }), { migrationsFolder: "./drizzle" });
  [{ id: cat }] = await q<{ id: number }>(`insert into categories (slug, name, image_url) values ('c', 'C', '/x.svg') returning id`);
  [{ id: product }] = await q<{ id: number }>(`insert into products (slug, name, category_id, status) values ('p', 'Lamp', $1, 'active') returning id`, [cat]);
  [{ id: vA }, { id: vB }] = await q<{ id: number }>(
    `insert into product_variants (product_id, sku, color, size, price_mnt, stock) values ($1, 'A', 'Red', 'S', 50000, 10), ($1, 'B', 'Red', 'M', 20000, 10) returning id`,
    [product],
  );
}, 30_000);

beforeEach(async () => {
  await client.exec(`delete from ebarimt_receipts; delete from refunds; delete from payment_events; delete from payments; delete from orders;
    update product_variants set stock = 10 where sku in ('A', 'B');`);
  fake = new FakeReceipts();
  delivered = [];
  deps = { db, verify: fake, deliver: (orderId, r) => delivered.push({ orderId, ...r }) };
});

/* ---------- helpers ---------- */

/** An order: 2 × A (50,000) + 1 × B (20,000) + shipping 7,000 = 127,000. */
async function makeOrder(status: s.OrderStatus = "paid", extra: { consumerNo?: string } = {}) {
  const [{ id }] = await q<{ id: number }>(
    `insert into orders (email, status, subtotal_mnt, shipping_mnt, tax_mnt, total_mnt, receipt_consumer_no) values ('c@example.com', $1, 120000, 7000, 11545, 127000, $2) returning id`,
    [status, extra.consumerNo ?? null],
  );
  await q(
    `insert into order_items (order_id, product_id, variant_id, name, sku, options, image_url, unit_price_mnt, qty) values
     ($1, $2, $3, 'Lamp', 'A', 'Red / S', '/x.svg', 50000, 2), ($1, $2, $4, 'Lamp', 'B', 'Red / M', '/x.svg', 20000, 1)`,
    [id, product, vA, vB],
  );
  return id;
}
const orderRow = async (id: number) => (await q<{ status: string; refunded_mnt: number; carrier: string | null }>(`select status, refunded_mnt, carrier from orders where id = $1`, [id]))[0];
const itemIds = async (id: number) => (await q<{ id: number; sku: string }>(`select id, sku from order_items where order_id = $1 order by id`, [id])).reduce<Record<string, number>>((m, r) => ({ ...m, [r.sku]: r.id }), {});
const stock = async (v: number) => (await q<{ stock: number }>(`select stock from product_variants where id = $1`, [v]))[0].stock;
const receipts = async (orderId: number) =>
  q<{ idempotency_key: string; status: string; ddtd: string | null; amount_mnt: number; lottery: string | null; qr_data: string | null; error: string | null }>(
    `select idempotency_key, status, ddtd, amount_mnt, lottery, qr_data, error from ebarimt_receipts where order_id = $1 order by id`,
    [orderId],
  );
const refund = (orderId: number, p: Partial<RefundInput> = {}): RefundInput => ({
  orderId,
  amountMnt: 10_000,
  bankReference: `BANK-${Math.random().toString(36).slice(2, 10)}`,
  reason: "Гэмтэлтэй ирсэн",
  restock: [],
  adminId: ADMIN,
  adminName: "Admin",
  ...p,
});

/* ---------- Fulfilment: the state machine on the server ---------- */

describe("updateFulfillment", () => {
  it("refuses pending → shipped (unpaid orders can't ship)", async () => {
    const id = await makeOrder("pending");
    const r = await updateFulfillment(db, id, { to: "shipped", carrier: "Монгол шуудан", trackingNumber: "T1" }, "Admin");
    expect(r.ok).toBe(false);
    expect((await orderRow(id)).status).toBe("pending");
  });

  it("refuses admin → paid: only the payment flow marks an order paid", async () => {
    for (const from of ["pending", "cancelled"] as const) {
      const id = await makeOrder(from);
      expect((await updateFulfillment(db, id, { to: "paid" }, "Admin")).ok).toBe(false);
      expect((await orderRow(id)).status).toBe(from);
    }
  });

  it("refuses skipping steps, going backwards and refund statuses", async () => {
    const id = await makeOrder("paid");
    for (const to of ["shipped", "delivered", "pending", "refunded", "partially_refunded"] as const) {
      expect((await updateFulfillment(db, id, { to, carrier: "X", trackingNumber: "T" }, "Admin")).ok).toBe(false);
    }
    const done = await makeOrder("delivered");
    expect((await updateFulfillment(db, done, { to: "processing" }, "Admin")).ok).toBe(false);
    expect((await updateFulfillment(db, done, { to: "cancelled" }, "Admin")).ok).toBe(false);
  });

  it("walks paid → processing → shipped (tracking required) → delivered, with events", async () => {
    const id = await makeOrder("paid");
    expect(await updateFulfillment(db, id, { to: "processing" }, "Admin")).toEqual({ ok: true });
    expect((await updateFulfillment(db, id, { to: "shipped", carrier: "Монгол шуудан" }, "Admin")).ok).toBe(false);
    expect((await orderRow(id)).status).toBe("processing");
    expect(await updateFulfillment(db, id, { to: "shipped", carrier: "Монгол шуудан", trackingNumber: "MN123" }, "Admin")).toEqual({ ok: true });
    expect(await updateFulfillment(db, id, { to: "delivered" }, "Admin")).toEqual({ ok: true });
    expect(await orderRow(id)).toMatchObject({ status: "delivered", carrier: "Монгол шуудан" });
    const events = await q<{ status: string; actor: string }>(`select status, actor from order_events where order_id = $1 order by id`, [id]);
    expect(events.map((e) => e.status)).toEqual(["processing", "shipped", "delivered"]);
    expect(events.every((e) => e.actor === "Admin")).toBe(true);
  });

  it("admin cancel of a pending order gives the held stock back", async () => {
    const id = await makeOrder("pending");
    await q(`update product_variants set stock = stock - 2 where id = $1`, [vA]);
    expect(await updateFulfillment(db, id, { to: "cancelled" }, "Admin")).toEqual({ ok: true });
    expect(await stock(vA)).toBe(10);
    expect(await stock(vB)).toBe(11); // the fixture never took B: release is per order item
  });
});

/* ---------- Refunds ---------- */

describe("recordRefund", () => {
  it("refuses more than the remaining amount", async () => {
    const id = await makeOrder("delivered");
    const r = await recordRefund(db, refund(id, { amountMnt: 127_001 }));
    expect(r.ok).toBe(false);
    expect(await q(`select 1 from refunds`)).toHaveLength(0);
    // and after a partial refund, more than what is left
    expect((await recordRefund(db, refund(id, { amountMnt: 100_000 }))).ok).toBe(true);
    expect((await recordRefund(db, refund(id, { amountMnt: 27_001 }))).ok).toBe(false);
    expect((await orderRow(id)).refunded_mnt).toBe(100_000);
  });

  it("refuses a bank reference that was already recorded", async () => {
    const a = await makeOrder("paid");
    const b = await makeOrder("paid");
    expect((await recordRefund(db, refund(a, { bankReference: "TX-1" }))).ok).toBe(true);
    const dup = await recordRefund(db, refund(b, { bankReference: "TX-1" }));
    expect(dup).toEqual({ ok: false, error: expect.stringContaining("өмнө нь бүртгэгдсэн") });
    expect(await orderRow(b)).toMatchObject({ status: "paid", refunded_mnt: 0 });
  });

  it("partial → partially_refunded, then the rest → refunded, then nothing more", async () => {
    const id = await makeOrder("shipped");
    expect(await recordRefund(db, refund(id, { amountMnt: 27_000 }))).toEqual({ ok: true, status: "partially_refunded", refundId: expect.any(Number) });
    expect(await recordRefund(db, refund(id, { amountMnt: 100_000 }))).toEqual({ ok: true, status: "refunded", refundId: expect.any(Number) });
    expect((await recordRefund(db, refund(id, { amountMnt: 1 }))).ok).toBe(false);
    expect(await orderRow(id)).toMatchObject({ status: "refunded", refunded_mnt: 127_000 });
  });

  it("refuses refunds on unpaid or cancelled orders", async () => {
    for (const st of ["pending", "cancelled"] as const) expect((await recordRefund(db, refund(await makeOrder(st)))).ok).toBe(false);
  });

  it("requires a bank reference and a reason", async () => {
    const id = await makeOrder("paid");
    expect((await recordRefund(db, refund(id, { bankReference: "  " }))).ok).toBe(false);
    expect((await recordRefund(db, refund(id, { reason: "" }))).ok).toBe(false);
    expect((await recordRefund(db, refund(id, { amountMnt: 0 }))).ok).toBe(false);
  });

  it("restocks the chosen lines, never more than was bought, all or nothing", async () => {
    const id = await makeOrder("delivered");
    const items = await itemIds(id);
    expect((await recordRefund(db, refund(id, { restock: [{ orderItemId: items.A, qty: 1 }] }))).ok).toBe(true);
    expect(await stock(vA)).toBe(11);
    // 1 more of A is fine, 2 more is not (only 2 bought): the whole refund is refused, nothing changes.
    const over = await recordRefund(db, refund(id, { restock: [{ orderItemId: items.B, qty: 1 }, { orderItemId: items.A, qty: 2 }] }));
    expect(over.ok).toBe(false);
    expect(await stock(vA)).toBe(11);
    expect(await stock(vB)).toBe(10);
    expect((await orderRow(id)).refunded_mnt).toBe(10_000);
    // items of another order are refused
    const other = await makeOrder("paid");
    expect((await recordRefund(db, refund(other, { restock: [{ orderItemId: items.B, qty: 1 }] }))).ok).toBe(false);
  });
});

/* ---------- eBarimt ---------- */

describe("eBarimt", () => {
  it("issues an itemised receipt whose items add up to the total; lottery/QR are delivered, never stored", async () => {
    const id = await makeOrder("paid", { consumerNo: "12345678" });
    expect(await issueReceipt(deps, id)).toEqual({ status: "issued" });
    const [r] = await receipts(id);
    expect(r).toMatchObject({ idempotency_key: `order-${id}-ebarimt-1`, status: "issued", ddtd: "DDTD-1", amount_mnt: 127_000, lottery: null, qr_data: null });
    const body = JSON.parse(fake.calls[0].body) as CreateReceiptBody;
    expect(Object.keys(body)).toEqual(["amount", "consumerNo", "paymentCode", "items"]);
    expect(body.items).toEqual([
      { name: "Lamp (Red / S)", qty: 2, unitPrice: 50000 },
      { name: "Lamp (Red / M)", qty: 1, unitPrice: 20000 },
      { name: "Хүргэлт", qty: 1, unitPrice: 7000 },
    ]);
    expect(delivered).toEqual([{ orderId: id, lottery: "AB 12345678", qrData: "QR-DATA", ddtd: "DDTD-1", amountMnt: 127_000 }]);
    // calling again changes nothing
    expect(await issueReceipt(deps, id)).toEqual({ status: "issued" });
    expect(fake.calls).toHaveLength(1);
  });

  it("RESULT_UNKNOWN → unknown, and the retry sends the same key with a byte-identical body", async () => {
    const id = await makeOrder("paid");
    fake.fail = { n: 1, code: "RESULT_UNKNOWN", issueAnyway: true };
    expect(await issueReceipt(deps, id)).toEqual({ status: "unknown", error: "RESULT_UNKNOWN" });
    expect((await receipts(id))[0]).toMatchObject({ status: "unknown", error: "RESULT_UNKNOWN" });

    await q(`update ebarimt_receipts set updated_at = now() - interval '5 minutes'`);
    expect(await retryReceipts(deps)).toBe(1);
    expect(fake.calls).toHaveLength(2);
    expect(fake.calls[1]).toEqual(fake.calls[0]);
    expect(await receipts(id)).toEqual([expect.objectContaining({ idempotency_key: `order-${id}-ebarimt-1`, status: "issued", ddtd: "DDTD-1", error: null })]);
    // The replay carries no lottery (it was lost with the first response); nothing is stored either way.
    expect(delivered).toEqual([]);
  });

  it("THIRD_PARTY and timeouts are retried the same way; validation errors fail for the admin", async () => {
    const a = await makeOrder("paid");
    fake.fail = { n: 1, code: "THIRD_PARTY" };
    expect((await issueReceipt(deps, a)).status).toBe("unknown");
    expect((await issueReceipt(deps, a)).status).toBe("issued");
    expect(new Set(fake.calls.map((c) => c.key))).toEqual(new Set([`order-${a}-ebarimt-1`]));

    const b = await makeOrder("paid");
    fake.fail = { n: 1, code: "VALIDATION_FAILED" };
    expect((await issueReceipt(deps, b)).status).toBe("failed");
    // admin retry: same key again
    expect((await issueReceipt(deps, b)).status).toBe("issued");
    expect(fake.calls.filter((c) => c.key === `order-${b}-ebarimt-1`)).toHaveLength(2);
  });

  it("a key older than 24 h: IDEMPOTENCY_CONFLICT with ddtd records the issued receipt (lottery lost)", async () => {
    const id = await makeOrder("paid");
    fake.fail = { n: 1, code: "IDEMPOTENCY_CONFLICT", details: { ddtd: "DDTD-OLD" } };
    expect(await issueReceipt(deps, id)).toEqual({ status: "issued" });
    expect((await receipts(id))[0]).toMatchObject({ status: "issued", ddtd: "DDTD-OLD", error: "LOTTERY_LOST" });
  });

  it("unknown for over 24 h → failed (the console must be checked)", async () => {
    const id = await makeOrder("paid");
    fake.fail = { n: 1, code: "TIMEOUT" };
    await issueReceipt(deps, id);
    await q(`update ebarimt_receipts set created_at = now() - interval '25 hours'`);
    expect(await issueReceipt(deps, id)).toEqual({ status: "failed", error: "RESULT_UNKNOWN_24H" });
  });

  it("partial refund: cancels the receipt and issues a new one (new key) for what was kept", async () => {
    const id = await makeOrder("delivered");
    await issueReceipt(deps, id);
    await recordRefund(db, refund(id, { amountMnt: 27_000 }));
    expect(await reissueAfterRefund(deps, id)).toEqual({ ok: true, status: "issued" });
    expect(fake.cancels).toEqual(["DDTD-1"]);
    const rows = await receipts(id);
    expect(rows.map((r) => [r.idempotency_key, r.status, r.amount_mnt])).toEqual([
      [`order-${id}-ebarimt-1`, "returned", 127_000],
      [`order-${id}-ebarimt-2`, "issued", 100_000],
    ]);
    const body = JSON.parse(fake.calls[1].body) as CreateReceiptBody;
    expect(body.amount).toBe(100_000);
    expect(body.items).toBeUndefined();
    expect(body.name).toContain(`ORD-${id}`);
  });

  it("full refund: cancels only", async () => {
    const id = await makeOrder("paid");
    await issueReceipt(deps, id);
    await recordRefund(db, refund(id, { amountMnt: 127_000 }));
    expect(await reissueAfterRefund(deps, id)).toEqual({ ok: true, status: "none" });
    expect((await receipts(id)).map((r) => r.status)).toEqual(["returned"]);
    expect(fake.calls).toHaveLength(1);
  });

  it("a receipt already returned in the console (ALREADY_RETURNED) still lets the reissue go on", async () => {
    const id = await makeOrder("paid");
    await issueReceipt(deps, id);
    await fake.cancelReceipt("DDTD-1");
    await recordRefund(db, refund(id, { amountMnt: 7_000 }));
    expect(await reissueAfterRefund(deps, id)).toEqual({ ok: true, status: "issued" });
  });

  it("refund while the receipt is unresolved: refused, then settled (issue → cancel → reissue) by the retry", async () => {
    const id = await makeOrder("paid");
    fake.fail = { n: 1, code: "RESULT_UNKNOWN", issueAnyway: true };
    await issueReceipt(deps, id);
    await recordRefund(db, refund(id, { amountMnt: 27_000 }));
    expect((await reissueAfterRefund(deps, id)).ok).toBe(false);
    expect(fake.cancels).toEqual([]);
    expect(await settleReceipt(deps, id)).toEqual({ ok: true, status: "issued" });
    expect(fake.cancels).toEqual(["DDTD-1"]);
    expect((await receipts(id)).map((r) => [r.status, r.amount_mnt])).toEqual([
      ["returned", 127_000],
      ["issued", 100_000],
    ]);
  });

  it("an unresolved receipt is still resolved (and cancelled) after a full refund", async () => {
    const id = await makeOrder("paid");
    fake.fail = { n: 1, code: "RESULT_UNKNOWN", issueAnyway: true };
    await issueReceipt(deps, id);
    await recordRefund(db, refund(id, { amountMnt: 127_000 }));
    expect(await settleReceipt(deps, id)).toEqual({ ok: true, status: "none" });
    expect(fake.cancels).toEqual(["DDTD-1"]);
    expect((await receipts(id)).map((r) => r.status)).toEqual(["returned"]);
  });

  it("skips unpaid orders; the cron finds paid orders that never got a receipt", async () => {
    expect(await issueReceipt(deps, await makeOrder("pending"))).toEqual({ status: "skipped" });
    const id = await makeOrder("paid");
    await q(`update orders set updated_at = now() - interval '10 minutes' where id = $1`, [id]);
    expect(await retryReceipts(deps)).toBe(1);
    expect((await receipts(id))[0].status).toBe("issued");
  });
});

/* ---------- Product save ---------- */

const productIn = (p: Partial<ProductInput> = {}): ProductInput => ({
  name: "Ширээний чийдэн",
  slug: "shireenii-chiiden",
  categoryId: cat,
  brand: "Maison",
  status: "draft",
  description: "",
  highlights: [],
  tags: [],
  specs: [],
  images: [],
  seoTitle: "",
  seoDescription: "",
  variants: [{ sku: "LAMP-1", color: "Цагаан", size: "", priceMnt: 89_000, stock: 3, lowStockThreshold: 2 }],
  ...p,
});

describe("saveProductCore", () => {
  beforeEach(async () => {
    await client.exec(`delete from products where slug <> 'p'`);
  });

  it("refuses duplicate color + size combinations and duplicate SKUs within the product", async () => {
    const combo = await saveProductCore(db, productIn({ variants: [productIn().variants[0], { ...productIn().variants[0], sku: "LAMP-2", color: "цагаан" }] }));
    expect(combo).toMatchObject({ ok: false, path: ["variants", 1, "color"] });
    const sku = await saveProductCore(db, productIn({ variants: [productIn().variants[0], { ...productIn().variants[0], color: "Хар", sku: "lamp-1" }] }));
    expect(sku).toMatchObject({ ok: false, path: ["variants", 1, "sku"] });
  });

  it("refuses a SKU or slug used by another product", async () => {
    expect(await saveProductCore(db, productIn({ variants: [{ ...productIn().variants[0], sku: "A" }] }))).toMatchObject({ ok: false, error: expect.stringContaining("SKU") });
    expect(await saveProductCore(db, productIn({ slug: "p" }))).toMatchObject({ ok: false, path: ["slug"] });
  });

  it("refuses a compare-at price not above the price, and a price under 100₮", async () => {
    expect((await saveProductCore(db, productIn({ variants: [{ ...productIn().variants[0], compareAtMnt: 89_000 }] }))).ok).toBe(false);
    expect((await saveProductCore(db, productIn({ variants: [{ ...productIn().variants[0], priceMnt: 99 }] }))).ok).toBe(false);
  });

  it("creates, then updates in one go: removes, keeps and adds variants, swaps SKUs, replaces media", async () => {
    const created = await saveProductCore(db, productIn({ images: ["/a.svg", "/b.svg"], variants: [productIn().variants[0], { sku: "LAMP-2", color: "Хар", size: "", priceMnt: 89_000, stock: 1, lowStockThreshold: 2 }] }));
    if (!created.ok) throw new Error(created.error);
    const vs = await q<{ id: number; sku: string }>(`select id, sku from product_variants where product_id = $1 order by position`, [created.id]);
    const updated = await saveProductCore(
      db,
      productIn({
        id: created.id,
        status: "active",
        images: ["/b.svg"],
        variants: [
          { id: vs[1].id, sku: "LAMP-1", color: "Хар", size: "", priceMnt: 99_000, stock: 5, lowStockThreshold: 2 }, // took the other SKU
          { sku: "LAMP-3", color: "Улаан", size: "", priceMnt: 99_000, stock: 2, lowStockThreshold: 2 },
        ],
      }),
    );
    expect(updated).toEqual({ ok: true, id: created.id });
    const after = await q<{ id: number; sku: string; color: string }>(`select id, sku, color from product_variants where product_id = $1 order by position`, [created.id]);
    expect(after.map((v) => [v.sku, v.color])).toEqual([
      ["LAMP-1", "Хар"],
      ["LAMP-3", "Улаан"],
    ]);
    expect(after[0].id).toBe(vs[1].id);
    expect(await q(`select url from product_media where product_id = $1`, [created.id])).toEqual([{ url: "/b.svg" }]);
  });

  it("refuses a variant id that belongs to another product", async () => {
    const r = await saveProductCore(db, productIn({ variants: [{ id: vA, sku: "X1", color: "", size: "", priceMnt: 1000, stock: 1, lowStockThreshold: 1 }] }));
    expect(r.ok).toBe(false);
    expect(await stock(vA)).toBe(10);
  });
});

/* ---------- CSV export ---------- */

describe("orders CSV", () => {
  it("estimates the QPay fee as ceil(1%) + 50₮", () => {
    expect(qpayFeeEstimate(127_000)).toBe(1_320);
    expect(qpayFeeEstimate(12_345)).toBe(174);
    expect(qpayFeeEstimate(0)).toBe(0);
  });

  it("has a BOM, Mongolian headers, net and fee per paid order, and neutralises formulas", () => {
    const csv = ordersCsv([
      { id: 1001, createdAt: new Date("2026-12-01T03:00:00Z"), status: "partially_refunded", email: "=HYPERLINK(1)", phone: "99112233", subtotalMnt: 120000, shippingMnt: 7000, taxMnt: 11545, totalMnt: 127000, refundedMnt: 27000, paidAt: null, ddtd: "D1" },
      { id: 1002, createdAt: new Date("2026-12-01T03:00:00Z"), status: "cancelled", email: "a,b@example.com", phone: null, subtotalMnt: 1000, shippingMnt: 0, taxMnt: 0, totalMnt: 1000, refundedMnt: 0, paidAt: null, ddtd: null },
    ]);
    expect(csv.startsWith("\uFEFFЗахиалга,")).toBe(true);
    const [, paid, cancelled] = csv.trimEnd().split("\r\n");
    expect(paid).toBe("ORD-1001,2026-12-01 11:00,Хэсэгчлэн буцаагдсан,'=HYPERLINK(1),99112233,120000,7000,11545,127000,27000,100000,1320,,D1");
    expect(cancelled).toContain('"a,b@example.com"');
    expect(cancelled).toContain(",1000,0,0,0,,");
  });
});
