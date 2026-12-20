// Phase 5 mandatory tests (Implementation Plan §2, phase 5.10) for checkout, markPaid, polling and the cron.
// Real migrations on PGlite; Verify.MN is an in-memory fake that can time out, fail, or report another amount.
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import type { AppDb } from "@/db/types";
import { withCreateRetry } from "@/lib/verifymn/client";
import { VerifyError, type VerifyErrorCode } from "@/lib/verifymn/errors";
import type { CreateInvoiceBody, CreatedInvoice, InvoiceStatus, VerifyClient } from "@/lib/verifymn/types";
import { cartHash, createOrder, type CheckoutDeps, type CheckoutInput } from "@/server/checkout";
import { cancelPendingOrder, expireHolds, isFirstPaid, markPaid, refreshPayment } from "@/server/payments";
import { reconcile } from "@/server/reconcile";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";

const client = new PGlite({ extensions: { pg_trgm } });
const db = drizzle({ client, schema: s }) as unknown as AppDb;
const q = async <T>(text: string, params: unknown[] = []) => (await client.query<T>(text, params)).rows;

/* ---------- Fake Verify.MN ---------- */

class FakeVerify implements VerifyClient {
  readonly mode = "mock" as const;
  invoices = new Map<string, InvoiceStatus & { key: string; body: CreateInvoiceBody }>();
  createCalls = 0;
  /** The next N create calls fail with this code (TIMEOUT = the request timed out). */
  failCreates: { n: number; code: VerifyErrorCode } = { n: 0, code: "TIMEOUT" };
  getFails = false;

  async createInvoice(key: string, body: CreateInvoiceBody): Promise<CreatedInvoice> {
    this.createCalls++;
    if (this.failCreates.n > 0) {
      this.failCreates.n--;
      throw new VerifyError(this.failCreates.code, "fake failure");
    }
    let inv = [...this.invoices.values()].find((i) => i.key === key);
    if (inv && JSON.stringify(inv.body) !== JSON.stringify(body)) throw new VerifyError("IDEMPOTENCY_CONFLICT", "conflict", 422);
    if (!inv) {
      const invoiceId = `inv-${this.invoices.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
      inv = { invoiceId, key, body, status: "OPEN", amount: body.amount, description: body.description, paidAt: null, expiresAt: new Date(Date.now() + 864e5).toISOString() };
      this.invoices.set(invoiceId, inv);
    }
    return { ...inv, qrText: `QR:${inv.invoiceId}`, qrImage: "", urls: [] };
  }
  async getInvoice(id: string): Promise<InvoiceStatus> {
    if (this.getFails) throw new VerifyError("TIMEOUT", "fake timeout");
    const inv = this.invoices.get(id);
    if (!inv) throw new VerifyError("NOT_FOUND", "nope", 404);
    return { invoiceId: inv.invoiceId, status: inv.status, amount: inv.amount, description: inv.description, paidAt: inv.paidAt, expiresAt: inv.expiresAt };
  }
  async createReceipt(): Promise<never> {
    throw new VerifyError("SERVICE_DISABLED", "not used in these tests");
  }
  async cancelReceipt(): Promise<never> {
    throw new VerifyError("SERVICE_DISABLED", "not used in these tests");
  }
  /** The customer pays (optionally a different amount than invoiced). */
  pay(id: string, amount?: number) {
    const inv = this.invoices.get(id)!;
    Object.assign(inv, { status: "PAID", paidAt: new Date().toISOString(), amount: amount ?? inv.amount });
  }
}

let fake: FakeVerify;
let deps: CheckoutDeps;
let cat: number, product: number, vLast: number, vMany: number;

beforeAll(async () => {
  await client.exec(`create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, name text not null, email text not null, role text);
    insert into neon_auth."user" values ('${A}', 'A', 'a@example.com', null), ('${B}', 'B', 'b@example.com', null);`);
  await migrate(drizzle({ client, schema: s }), { migrationsFolder: "./drizzle" });
  [{ id: cat }] = await q<{ id: number }>(`insert into categories (slug, name, image_url) values ('c', 'C', '/x.svg') returning id`);
  [{ id: product }] = await q<{ id: number }>(`insert into products (slug, name, category_id, status) values ('p', 'Lamp', $1, 'active') returning id`, [cat]);
  [{ id: vLast }, { id: vMany }] = await q<{ id: number }>(
    `insert into product_variants (product_id, sku, size, price_mnt, stock) values ($1, 'LAST', 'S', 50000, 1), ($1, 'MANY', 'M', 120000, 100) returning id`,
    [product],
  );
}, 30_000);

beforeEach(async () => {
  await client.exec(`delete from payment_events; delete from payments; delete from orders; delete from carts; delete from rate_limits;
    update product_variants set stock = case sku when 'LAST' then 1 else 100 end, price_mnt = case sku when 'LAST' then 50000 else 120000 end;`);
  fake = new FakeVerify();
  deps = { db, verify: withCreateRetry(fake, { backoffMs: () => 0 }), callbackUrl: (id) => `https://shop.test/api/verify/qpay/callback?order=${id}` };
});

/* ---------- helpers ---------- */

async function cartFor(user: string, lines: [number, number][]) {
  const [{ id }] = await q<{ id: string }>(`insert into carts (user_id) values ($1) on conflict (user_id) do update set updated_at = now() returning id`, [user]);
  await q(`delete from cart_items where cart_id = $1`, [id]);
  for (const [v, n] of lines) await q(`insert into cart_items (cart_id, variant_id, qty) values ($1, $2, $3)`, [id, v, n]);
  return id;
}
const input = (user: string, cartId: string): CheckoutInput => ({
  userId: user,
  email: `${user}@example.com`,
  cartId,
  address: { name: "Бат", phone: "99112233", city: "Улаанбаатар", district: "Баянгол", khoroo: "3-р хороо", line1: "12-р байр, 45 тоот" },
  shippingMethod: "standard",
  receipt: { type: "citizen" },
});
const stock = async (v: number) => (await q<{ stock: number }>(`select stock from product_variants where id = $1`, [v]))[0].stock;
const order = async (id: number) => (await q<{ status: string; total_mnt: number }>(`select status, total_mnt from orders where id = $1`, [id]))[0];
const paymentOf = async (orderId: number) =>
  (await q<{ id: number; invoice_id: string; status: string; idempotency_key: string }>(`select id, invoice_id, status, idempotency_key from payments where order_id = $1 order by id desc`, [orderId]))[0];
const paidEvents = async (orderId: number) => (await q(`select 1 from order_events where order_id = $1 and status = 'paid'`, [orderId])).length;

async function placed(user = A, lines: [number, number][] = [[vMany, 1]]) {
  const r = await createOrder(deps, input(user, await cartFor(user, lines)));
  if (!r.ok) throw new Error(r.message);
  return { orderId: r.orderId, payment: await paymentOf(r.orderId) };
}

/* ---------- tests ---------- */

describe("checkout", () => {
  it("prices from the DB, reserves stock, snapshots the items and opens an invoice", async () => {
    const { orderId, payment } = await placed(A, [[vMany, 2]]);
    const o = await order(orderId);
    expect(o).toEqual({ status: "pending", total_mnt: 240_000 + 7_000 });
    expect(await stock(vMany)).toBe(98);
    expect(payment.status).toBe("open");
    expect(payment.idempotency_key).toBe(`order-${orderId}-1`);
    expect([...fake.invoices.values()][0].body).toEqual({ amount: 247_000, description: `Maison ORD-${orderId}`, callbackUrl: `https://shop.test/api/verify/qpay/callback?order=${orderId}` });
  });

  it("two customers race for the last item: exactly one order succeeds", async () => {
    const [ca, cb] = [await cartFor(A, [[vLast, 1]]), await cartFor(B, [[vLast, 1]])];
    const results = await Promise.all([createOrder(deps, input(A, ca)), createOrder(deps, input(B, cb))]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ code: "STOCK" });
    expect(await stock(vLast)).toBe(0);
    expect(await q(`select 1 from orders`)).toHaveLength(1);
  });

  it("the same cart submitted twice (in a row or at once) makes one order", async () => {
    const cartId = await cartFor(A, [[vMany, 1]]);
    const first = await createOrder(deps, input(A, cartId));
    const again = await createOrder(deps, input(A, cartId));
    expect(again).toEqual({ ok: true, orderId: (first as { orderId: number }).orderId, existing: true });

    await client.exec(`delete from payment_events; delete from payments; delete from orders`);
    const both = await Promise.all([createOrder(deps, input(A, cartId)), createOrder(deps, input(A, cartId))]);
    expect(both.every((r) => r.ok)).toBe(true);
    expect(new Set(both.map((r) => (r as { orderId: number }).orderId)).size).toBe(1);
    expect(await q(`select 1 from orders`)).toHaveLength(1);
    expect(fake.invoices.size).toBe(2); // one per order: the first pair's and this one's
  });

  it("an invoice request that times out is retried with the same key: one invoice", async () => {
    fake.failCreates = { n: 2, code: "TIMEOUT" };
    const { payment } = await placed();
    expect(fake.createCalls).toBe(3);
    expect(fake.invoices.size).toBe(1);
    expect(payment.status).toBe("open");
  });

  it("Verify.MN down (5xx / timeout every time): create_failed, stock back, a clear message", async () => {
    fake.failCreates = { n: 99, code: "SERVER_ERROR" };
    const cartId = await cartFor(A, [[vMany, 3]]);
    const r = await createOrder(deps, input(A, cartId));
    expect(r).toMatchObject({ ok: false, code: "PAYMENT" });
    expect((r as { message: string }).message).toMatch(/QPay/);
    const orderId = (r as { orderId: number }).orderId;
    expect(await order(orderId)).toMatchObject({ status: "cancelled" });
    expect((await paymentOf(orderId)).status).toBe("create_failed");
    expect(await stock(vMany)).toBe(100);
    expect(fake.createCalls).toBe(3); // ≤ 3 attempts
  });

  it("refuses totals QPay can't take, and an empty cart", async () => {
    expect(await createOrder(deps, input(A, await cartFor(A, [])))).toMatchObject({ ok: false, code: "EMPTY" });
    await q(`update product_variants set price_mnt = 50000001 where id = $1`, [vMany]);
    expect(await createOrder(deps, input(A, await cartFor(A, [[vMany, 2]])))).toMatchObject({ ok: false, code: "AMOUNT" });
    expect(await stock(vMany)).toBe(100);
  });
});

describe("markPaid", () => {
  it("a callback twice, plus a poll at the same moment → one `paid` event, one confirmation", async () => {
    const { orderId, payment } = await placed();
    fake.pay(payment.invoice_id);
    const results = await Promise.all([
      refreshPayment(deps, payment.id, { source: "callback", force: true }),
      refreshPayment(deps, payment.id, { source: "callback", force: true }),
      refreshPayment(deps, payment.id, { source: "poll" }),
    ]);
    const confirmations = results.filter((r) => r.checked && "paid" in r && r.paid && isFirstPaid(r.paid));
    expect(confirmations).toHaveLength(1);
    expect(await paidEvents(orderId)).toBe(1);
    expect(await order(orderId)).toMatchObject({ status: "paid" });
    // markPaid itself is idempotent too.
    expect(await markPaid(db, { invoiceId: payment.invoice_id, amount: 127_000, source: "callback" })).toMatchObject({ outcome: "already" });
    expect(await paidEvents(orderId)).toBe(1);
  });

  it("a different amount → amount_mismatch, never paid", async () => {
    const { orderId, payment } = await placed();
    fake.pay(payment.invoice_id, 100);
    const r = await refreshPayment(deps, payment.id, { source: "callback", force: true });
    expect(r).toMatchObject({ checked: true, status: "PAID", paid: { outcome: "amount_mismatch" } });
    expect(await order(orderId)).toMatchObject({ status: "pending" });
    expect((await paymentOf(orderId)).status).toBe("amount_mismatch");
  });

  it("no callback ever: the poll alone marks it paid", async () => {
    const { orderId, payment } = await placed();
    expect(await refreshPayment(deps, payment.id, { source: "poll" })).toMatchObject({ checked: true, status: "OPEN" });
    fake.pay(payment.invoice_id);
    expect(await refreshPayment(deps, payment.id, { source: "poll" })).toEqual({ checked: false }); // throttled: < 3 s
    await q(`update payments set last_checked_at = now() - interval '5 seconds' where id = $1`, [payment.id]);
    expect(await refreshPayment(deps, payment.id, { source: "poll" })).toMatchObject({ paid: { outcome: "paid" } });
    expect(await order(orderId)).toMatchObject({ status: "paid" });
  });

  it("no callback ever: the cron alone marks it paid", async () => {
    const { orderId, payment } = await placed();
    fake.pay(payment.invoice_id);
    const paid: number[] = [];
    const report = await reconcile({ ...deps, onPaid: (r) => paid.push(r.orderId!) });
    expect(report).toMatchObject({ paid: 1, errors: 0 });
    expect(paid).toEqual([orderId]);
    expect(await order(orderId)).toMatchObject({ status: "paid" });
    expect(await paidEvents(orderId)).toBe(1);
  });

  it("a Verify.MN outage during the check changes nothing (callback answers 503, cron retries later)", async () => {
    const { orderId, payment } = await placed();
    fake.pay(payment.invoice_id);
    fake.getFails = true;
    expect(await refreshPayment(deps, payment.id, { source: "callback", force: true })).toMatchObject({ checked: true, error: "TIMEOUT" });
    expect(await order(orderId)).toMatchObject({ status: "pending" });
    fake.getFails = false;
    await q(`update payments set last_checked_at = now() - interval '5 seconds' where id = $1`, [payment.id]);
    expect(await reconcile(deps)).toMatchObject({ paid: 1 });
  });

  it("the cron settles payments before releasing holds (paid-but-no-callback is not cancelled)", async () => {
    const { orderId, payment } = await placed();
    await q(`update orders set hold_expires_at = now() - interval '1 minute' where id = $1`, [orderId]);
    fake.pay(payment.invoice_id);
    expect(await reconcile(deps)).toMatchObject({ paid: 1, holdsExpired: 0 });
    expect(await order(orderId)).toMatchObject({ status: "paid" });
  });
});

describe("holds, cancelling and late payments", () => {
  it("an expired hold cancels the order and gives the stock back (once)", async () => {
    const { orderId } = await placed(A, [[vMany, 4]]);
    expect(await stock(vMany)).toBe(96);
    await q(`update orders set hold_expires_at = now() - interval '1 minute' where id = $1`, [orderId]);
    expect(await expireHolds(db)).toBe(1);
    expect(await expireHolds(db)).toBe(0);
    expect(await order(orderId)).toMatchObject({ status: "cancelled" });
    expect(await stock(vMany)).toBe(100);
  });

  it("the customer cancels their own order; another user cannot", async () => {
    const { orderId } = await placed(A, [[vMany, 2]]);
    expect(await cancelPendingOrder(db, orderId, { actor: "customer", note: "x", userId: B })).toBe(false);
    expect(await cancelPendingOrder(db, orderId, { actor: "customer", note: "x", userId: A })).toBe(true);
    expect(await cancelPendingOrder(db, orderId, { actor: "customer", note: "x", userId: A })).toBe(false);
    expect(await stock(vMany)).toBe(100);
  });

  it("late payment with stock available → paid again, stock taken again", async () => {
    const { orderId, payment } = await placed(A, [[vMany, 2]]);
    await cancelPendingOrder(db, orderId, { actor: "system", note: "hold" });
    expect(await stock(vMany)).toBe(100);
    fake.pay(payment.invoice_id);
    expect(await refreshPayment(deps, payment.id, { source: "cron" })).toMatchObject({ paid: { outcome: "late_paid" } });
    expect(await order(orderId)).toMatchObject({ status: "paid" });
    expect(await stock(vMany)).toBe(98);
  });

  it("late payment after the last item was sold → paid_needs_refund, order stays cancelled", async () => {
    const { orderId, payment } = await placed(A, [[vLast, 1]]);
    await cancelPendingOrder(db, orderId, { actor: "system", note: "hold" });
    await placed(B, [[vLast, 1]]); // someone else buys it
    fake.pay(payment.invoice_id);
    expect(await refreshPayment(deps, payment.id, { source: "cron" })).toMatchObject({ paid: { outcome: "needs_refund" } });
    expect(await order(orderId)).toMatchObject({ status: "cancelled" });
    expect((await paymentOf(orderId)).status).toBe("paid_needs_refund");
    expect(await stock(vLast)).toBe(0);
  });

  it("a payment stuck in `creating` (crash after Verify.MN answered) is finished by the cron with the same key", async () => {
    const { orderId, payment } = await placed();
    // The server died before saving Verify.MN's answer.
    await q(`update payments set status = 'creating', invoice_id = null, created_at = now() - interval '5 minutes' where id = $1`, [payment.id]);
    expect(await reconcile(deps)).toMatchObject({ invoicesCreated: 1, errors: 0 });
    const again = await paymentOf(orderId);
    expect(again).toMatchObject({ status: "open", invoice_id: payment.invoice_id });
    expect(fake.invoices.size).toBe(1); // same Idempotency-Key → the same invoice, not a second one
  });
});

describe("cart hash", () => {
  it("is stable for the same lines in any order and changes with price or quantity", () => {
    const a = cartHash([{ variantId: 1, qty: 1, unitPriceMnt: 10 }, { variantId: 2, qty: 3, unitPriceMnt: 20 }]);
    expect(cartHash([{ variantId: 2, qty: 3, unitPriceMnt: 20 }, { variantId: 1, qty: 1, unitPriceMnt: 10 }])).toBe(a);
    expect(cartHash([{ variantId: 1, qty: 2, unitPriceMnt: 10 }, { variantId: 2, qty: 3, unitPriceMnt: 20 }])).not.toBe(a);
    expect(cartHash([{ variantId: 1, qty: 1, unitPriceMnt: 11 }, { variantId: 2, qty: 3, unitPriceMnt: 20 }])).not.toBe(a);
  });
});
