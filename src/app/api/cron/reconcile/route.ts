import { timingSafeEqual } from "node:crypto";
import { pool } from "@/db";
import { paymentsEnv } from "@/lib/env";
import { retryReceipts } from "@/server/ebarimt";
import { emailCron } from "@/server/email";
import { ebarimtDeps, ebarimtEnabled, onOrderPaid, paymentDeps } from "@/server/payment-service";
import { reconcile } from "@/server/reconcile";

// Vercel Cron, every 5 minutes (vercel.json). Vercel sends "Authorization: Bearer $CRON_SECRET".
export const maxDuration = 60;

const LOCK_KEY = 4_200_501; // pg advisory lock id for this job

function authorized(header: string | null) {
  const expected = Buffer.from(`Bearer ${paymentsEnv().CRON_SECRET}`);
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  if (!authorized(request.headers.get("authorization"))) return new Response("unauthorized", { status: 401 });

  // One run at a time: a session-level advisory lock on a dedicated connection.
  const conn = await pool.connect();
  try {
    const { rows } = await conn.query<{ locked: boolean }>("select pg_try_advisory_lock($1) as locked", [LOCK_KEY]);
    if (!rows[0]?.locked) return Response.json({ skipped: "another run is in progress" });
    try {
      const report = {
        ...(await reconcile({ ...paymentDeps(), onPaid: onOrderPaid })),
        receiptsIssued: ebarimtEnabled() ? await retryReceipts(ebarimtDeps()) : 0,
        // Last: emails (retries, missed confirmations, owner alerts). A mail problem never blocks payments.
        ...(await emailCron().catch((e) => (console.error("[cron] email step failed:", e instanceof Error ? e.message : e), { emailError: true }))),
      };
      if (report.errors) console.warn("[cron] reconcile finished with errors", report);
      return Response.json(report, { headers: { "Cache-Control": "no-store" } });
    } finally {
      await conn.query("select pg_advisory_unlock($1)", [LOCK_KEY]);
    }
  } finally {
    conn.release();
  }
}
