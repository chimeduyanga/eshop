import "server-only";
import { and, desc, eq, inArray, lt, notExists, sql } from "drizzle-orm";
import { ebarimtReceipts, orderItems, orders, type OrderStatus } from "@/db/schema";
import type { AppDb } from "@/db/types";
import { STORE_NAME } from "@/lib/constants";
import { orderNumber } from "@/lib/utils";
import { isVerifyError } from "@/lib/verifymn/errors";
import type { CreateReceiptBody, VerifyClient } from "@/lib/verifymn/types";

// eBarimt through Verify.MN (Implementation Plan phase 6.5; docs/ebarimt-receipt.md read 2026-12-18).
//
// - One live receipt per order at a time. Rows: pending → issued | unknown (retry, same key) | failed (admin);
//   issued → returned (whole receipt cancelled; no partial returns exist).
// - The request body is rebuilt deterministically from the row and the order snapshot, so a retry sends the same
//   key with the same body (Verify.MN compares the body, field order included).
// - lottery / qrData arrive once and must not be stored: they go straight to `deliver` (the customer email, phase 9).
// - After a refund: cancel the receipt, then issue a new one for what the customer kept (new key: -ebarimt-<n>).

export type EbarimtDeps = {
  db: AppDb;
  verify: VerifyClient;
  /** Hands lottery / QR to the customer. Never persist them. */
  deliver?: (orderId: number, r: { lottery: string | null; qrData: string | null; ddtd: string | null; amountMnt: number }) => unknown;
};

/** Orders that were paid (and not fully refunded): they need a receipt for what was kept. */
const RECEIPT_STATUSES: OrderStatus[] = ["paid", "processing", "shipped", "delivered", "partially_refunded"];
const RETRY_CODES = ["RESULT_UNKNOWN", "THIRD_PARTY", "TIMEOUT", "NETWORK", "SERVER_ERROR", "IDEMPOTENCY_IN_PROGRESS", "RATE_LIMITED"];
const DAY_MS = 24 * 60 * 60 * 1000;

type Row = typeof ebarimtReceipts.$inferSelect;
type Order = typeof orders.$inferSelect;

export const receiptKey = (orderId: number, n: number) => `order-${orderId}-ebarimt-${n}`;

/** Deterministic body: the same row and order always give byte-identical JSON. */
export function receiptBody(row: Row, order: Order, items: (typeof orderItems.$inferSelect)[]): CreateReceiptBody {
  const body: CreateReceiptBody = { amount: row.amountMnt };
  // Itemised only while the receipt covers the whole order; after a partial refund, one line for what was kept.
  if (row.amountMnt !== order.totalMnt) body.name = `${STORE_NAME} ${orderNumber(order.id)} (буцаалтын дараах дүн)`;
  if (row.receiptType === "organization" && row.customerRegNo) body.customerRegNo = row.customerRegNo;
  else if (row.consumerNo) body.consumerNo = row.consumerNo;
  body.paymentCode = "BANK_TRANSFER_QPAY";
  if (row.amountMnt === order.totalMnt) {
    body.items = [...items]
      .sort((a, b) => a.id - b.id)
      .map((it) => ({ name: it.options ? `${it.name} (${it.options})` : it.name, qty: it.qty, unitPrice: it.unitPriceMnt }));
    if (order.shippingMnt > 0) body.items.push({ name: "Хүргэлт", qty: 1, unitPrice: order.shippingMnt });
  }
  return body;
}

const latestReceipt = async (db: AppDb, orderId: number) =>
  (await db.select().from(ebarimtReceipts).where(eq(ebarimtReceipts.orderId, orderId)).orderBy(desc(ebarimtReceipts.id)).limit(1))[0];

/** Creates the next receipt row for what the customer kept (or returns the live one). */
async function nextRow(db: AppDb, order: Order): Promise<Row | null> {
  const latest = await latestReceipt(db, order.id);
  if (latest && latest.status !== "returned") return latest;
  const amount = order.totalMnt - order.refundedMnt;
  if (amount <= 0) return null;
  const n = (await db.select({ n: sql<number>`count(*)::int` }).from(ebarimtReceipts).where(eq(ebarimtReceipts.orderId, order.id)))[0].n + 1;
  await db
    .insert(ebarimtReceipts)
    .values({
      orderId: order.id,
      idempotencyKey: receiptKey(order.id, n),
      amountMnt: amount,
      receiptType: order.receiptType,
      customerRegNo: order.receiptCustomerRegNo,
      consumerNo: order.receiptConsumerNo,
    })
    .onConflictDoNothing({ target: ebarimtReceipts.idempotencyKey });
  return (await latestReceipt(db, order.id)) ?? null;
}

export type IssueResult = { status: "issued" | "unknown" | "failed" | "skipped"; error?: string };

/** Sends one receipt row to Verify.MN (same key + same body on every try) and records the outcome. */
async function attempt(deps: EbarimtDeps, row: Row, order: Order): Promise<IssueResult> {
  const { db, verify } = deps;
  if (row.status === "issued") return { status: "issued" };
  // Same-key replays are honoured for 24 h; after that only the console can tell what happened.
  if (row.status === "unknown" && Date.now() - row.createdAt.getTime() > DAY_MS) {
    await db.update(ebarimtReceipts).set({ status: "failed", error: "RESULT_UNKNOWN_24H", updatedAt: sql`now()` }).where(eq(ebarimtReceipts.id, row.id));
    return { status: "failed", error: "RESULT_UNKNOWN_24H" };
  }
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  try {
    const r = await verify.createReceipt(row.idempotencyKey, receiptBody(row, order, items), { timeoutMs: 10_000 });
    await db
      .update(ebarimtReceipts)
      .set({ status: "issued", ddtd: r.ddtd, vatMnt: Math.round(r.vat), issuedAt: sql`now()`, attempts: sql`${ebarimtReceipts.attempts} + 1`, error: null, updatedAt: sql`now()` })
      .where(eq(ebarimtReceipts.id, row.id));
    if (r.lottery || r.qrData) await deps.deliver?.(order.id, { lottery: r.lottery, qrData: r.qrData, ddtd: r.ddtd ?? null, amountMnt: row.amountMnt });
    return { status: "issued" };
  } catch (e) {
    const code = isVerifyError(e) ? e.code : "ERROR";
    const lateDdtd = isVerifyError(e) && e.code === "IDEMPOTENCY_CONFLICT" && typeof e.details?.ddtd === "string" ? e.details.ddtd : null;
    if (lateDdtd) {
      // Key older than 24 h: Verify.MN tells us the receipt that was issued. Its lottery number is lost.
      await db
        .update(ebarimtReceipts)
        .set({ status: "issued", ddtd: lateDdtd, issuedAt: sql`now()`, attempts: sql`${ebarimtReceipts.attempts} + 1`, error: "LOTTERY_LOST", updatedAt: sql`now()` })
        .where(eq(ebarimtReceipts.id, row.id));
      return { status: "issued" };
    }
    const status = RETRY_CODES.includes(code) ? "unknown" : "failed";
    await db
      .update(ebarimtReceipts)
      .set({ status, error: code, attempts: sql`${ebarimtReceipts.attempts} + 1`, updatedAt: sql`now()` })
      .where(eq(ebarimtReceipts.id, row.id));
    return { status, error: code };
  }
}

/** Issues (or retries) the receipt for a paid order. Safe to call any number of times. */
export async function issueReceipt(deps: EbarimtDeps, orderId: number): Promise<IssueResult> {
  const [order] = await deps.db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) return { status: "skipped" };
  // An outstanding row is always resolved first (same key, same body), even if the order was refunded meanwhile:
  // Verify.MN may already have issued it, and only an issued receipt can be cancelled.
  const latest = await latestReceipt(deps.db, order.id);
  const outstanding = latest && latest.status !== "issued" && latest.status !== "returned";
  if (!outstanding && !RECEIPT_STATUSES.includes(order.status)) return { status: "skipped" };
  const row = outstanding ? latest : await nextRow(deps.db, order);
  if (!row) return { status: "skipped" };
  if (row.status === "failed") {
    // An admin retry: same key, same body (nothing was issued under it).
    await deps.db.update(ebarimtReceipts).set({ status: "pending", updatedAt: sql`now()` }).where(eq(ebarimtReceipts.id, row.id));
    row.status = "pending";
  }
  return attempt(deps, row, order);
}

export type ReissueResult = { ok: true; status: IssueResult["status"] | "none" } | { ok: false; error: string };

/**
 * After a refund: return (cancel) the current receipt, then issue one for the amount the customer kept.
 * A receipt still being issued can't be cancelled yet: the admin is told to retry once it's issued.
 */
export async function reissueAfterRefund(deps: EbarimtDeps, orderId: number): Promise<ReissueResult> {
  const { db, verify } = deps;
  const current = await latestReceipt(db, orderId);
  if (current && (current.status === "pending" || current.status === "unknown")) {
    await db.update(ebarimtReceipts).set({ error: "REFUND_WHILE_PENDING", updatedAt: sql`now()` }).where(eq(ebarimtReceipts.id, current.id));
    return { ok: false, error: "И-баримт олгогдож дуусаагүй байна. Олгогдсоны дараа «Баримт дахин олгох»-ыг дарна уу." };
  }
  if (current?.status === "issued" && current.ddtd) {
    try {
      await verify.cancelReceipt(current.ddtd, { timeoutMs: 10_000 });
    } catch (e) {
      const code = isVerifyError(e) ? e.code : "ERROR";
      if (code !== "ALREADY_RETURNED") {
        await db.update(ebarimtReceipts).set({ error: `CANCEL_${code}`, updatedAt: sql`now()` }).where(eq(ebarimtReceipts.id, current.id));
        return { ok: false, error: "И-баримтыг цуцалж чадсангүй. Дараа дахин оролдоно уу." };
      }
    }
    await db.update(ebarimtReceipts).set({ status: "returned", returnedAt: sql`now()`, error: null, updatedAt: sql`now()` }).where(eq(ebarimtReceipts.id, current.id));
  }
  const r = await issueReceipt(deps, orderId);
  return r.status === "failed" ? { ok: false, error: "Шинэ и-баримт олгож чадсангүй (самбар дээр харагдана)." } : { ok: true, status: r.status === "skipped" ? "none" : r.status };
}

/**
 * Brings the receipt in line with the order: resolve an outstanding row, then, if a refund changed what the
 * customer kept, cancel and reissue. Used by the cron and the admin's «Баримт дахин олгох».
 */
export async function settleReceipt(deps: EbarimtDeps, orderId: number): Promise<ReissueResult> {
  const r = await issueReceipt(deps, orderId);
  if (r.status === "failed") return { ok: false, error: `И-баримт олгож чадсангүй (${r.error}).` };
  if (r.status === "unknown") return { ok: false, error: "Verify.MN-ийн хариу тодорхойгүй — 5 минут тутам ижил түлхүүрээр дахин оролдоно." };
  const [order] = await deps.db.select().from(orders).where(eq(orders.id, orderId));
  const latest = await latestReceipt(deps.db, orderId);
  if (order && latest?.status === "issued" && latest.amountMnt !== order.totalMnt - order.refundedMnt) return reissueAfterRefund(deps, orderId);
  return { ok: true, status: r.status === "skipped" ? "none" : r.status };
}

/** Cron: retry pending/unknown receipts (a few minutes apart) and paid orders that never got one. */
export async function retryReceipts(deps: EbarimtDeps, limit = 50) {
  const { db } = deps;
  const stale = await db
    .select({ orderId: ebarimtReceipts.orderId })
    .from(ebarimtReceipts)
    .where(and(inArray(ebarimtReceipts.status, ["pending", "unknown"]), lt(ebarimtReceipts.updatedAt, sql`now() - interval '2 minutes'`)))
    .limit(limit);
  const missing = await db
    .select({ orderId: orders.id })
    .from(orders)
    .where(
      and(
        inArray(orders.status, RECEIPT_STATUSES),
        lt(orders.updatedAt, sql`now() - interval '2 minutes'`),
        sql`${orders.updatedAt} > now() - interval '7 days'`,
        notExists(db.select({ x: sql`1` }).from(ebarimtReceipts).where(eq(ebarimtReceipts.orderId, orders.id))),
      ),
    )
    .limit(limit);
  let issued = 0;
  for (const orderId of new Set([...stale, ...missing].map((r) => r.orderId))) {
    const r = await settleReceipt(deps, orderId);
    if (r.ok && r.status === "issued") issued++;
  }
  return issued;
}
