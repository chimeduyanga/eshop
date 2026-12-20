import "server-only";
import { and, asc, eq, lt, sql } from "drizzle-orm";
import { aiUsage, orders, payments, rateLimits } from "@/db/schema";
import { createInvoiceFor, type CheckoutDeps } from "./checkout";
import { expireHolds, isFirstPaid, refreshPayment, type MarkPaidResult } from "./payments";

// Reconcile cron (Implementation Plan §1.6), every 5 minutes. Every step is safe to run twice at once
// (conditional updates, row locks, the 3-second check throttle); the route adds an advisory lock on top.
//
// Order matters: confirm payments first, so a customer who paid but whose callback never came is marked
// paid before their stock hold is released.

export type ReconcileReport = { invoicesCreated: number; checked: number; paid: number; errors: number; holdsExpired: number };

export async function reconcile(deps: CheckoutDeps & { onPaid?: (r: MarkPaidResult) => unknown; limit?: number }): Promise<ReconcileReport> {
  const { db } = deps;
  const limit = deps.limit ?? 50;
  const report: ReconcileReport = { invoicesCreated: 0, checked: 0, paid: 0, errors: 0, holdsExpired: 0 };

  // 1. Invoices whose creation was interrupted (crash between the transaction and Verify.MN): same key, same body.
  const stuck = await db
    .select({ id: payments.id })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(and(eq(payments.status, "creating"), eq(orders.status, "pending"), lt(payments.createdAt, sql`now() - interval '2 minutes'`)))
    .limit(limit);
  for (const { id } of stuck) {
    if ((await createInvoiceFor(deps, id, "cron")).ok) report.invoicesCreated++;
    else report.errors++;
  }

  // 2. Open invoices, least recently checked first (pending orders and cancelled ones that may still be paid late).
  const open = await db
    .select({ id: payments.id })
    .from(payments)
    .where(eq(payments.status, "open"))
    .orderBy(sql`${payments.lastCheckedAt} asc nulls first`, asc(payments.id))
    .limit(limit);
  for (const { id } of open) {
    const r = await refreshPayment(deps, id, { source: "cron", timeoutMs: 5_000 });
    if (!r.checked) continue;
    report.checked++;
    if ("error" in r) report.errors++;
    else if (r.paid && isFirstPaid(r.paid)) {
      report.paid++;
      await deps.onPaid?.(r.paid);
    }
  }

  // 3. Holds that ran out.
  report.holdsExpired = await expireHolds(db, limit);

  // 4. Housekeeping: old rate-limit windows and AI credit counters older than a week.
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, sql`now() - interval '1 day'`));
  await db.delete(aiUsage).where(lt(aiUsage.day, sql`current_date - 7`));

  // Email / eBarimt retries join here in phases 6 and 9 (orders.confirmationEmailSentAt, ebarimt_receipts.status).
  return report;
}
