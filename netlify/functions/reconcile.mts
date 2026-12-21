// Netlify scheduled function: the stand-in for Vercel Cron (vercel.json), which Netlify ignores.
// Every 5 minutes it calls the same route Vercel would, with the same "Authorization: Bearer $CRON_SECRET", so the
// route's lock, reconcile, receipt retries and email jobs run unchanged. Scheduled functions run only on the published
// production deploy and stop after 30 s; the route does the work, this only triggers it.

export const config = { schedule: "*/5 * * * *" };

type Env = Record<string, string | undefined>;

/** Calls /api/cron/reconcile on this site and returns its JSON report. Throws on a missing setting or a non-2xx. */
export async function callReconcile(env: Env, fetchImpl: typeof fetch = fetch) {
  const base = env.NEXT_PUBLIC_APP_URL || env.URL; // URL: the site's main address, set by Netlify
  if (!base) throw new Error("NEXT_PUBLIC_APP_URL (or Netlify's URL) is not set");
  if (!env.CRON_SECRET) throw new Error("CRON_SECRET is not set");
  const res = await fetchImpl(new URL("/api/cron/reconcile", base), {
    headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`/api/cron/reconcile responded ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

async function scheduledReconcile() {
  const report = await callReconcile(process.env);
  console.log("[cron] reconcile", JSON.stringify(report)); // counts only, never secrets
}
export default scheduledReconcile;
