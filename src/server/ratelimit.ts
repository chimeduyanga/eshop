import "server-only";
import { sql } from "drizzle-orm";
import { rateLimits } from "@/db/schema";
import type { AppDb } from "@/db/types";

/**
 * Fixed-window rate limit in Postgres (ASSUMPTION T1). One atomic upsert per hit; true = allowed.
 * Old windows are deleted by the reconcile cron.
 */
export async function rateLimit(db: AppDb, key: string, limit: number, windowSec: number) {
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart: sql`to_timestamp(floor(extract(epoch from now()) / ${windowSec}) * ${windowSec})`, count: 1 })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { count: sql`${rateLimits.count} + 1` } })
    .returning({ count: rateLimits.count });
  return row.count <= limit;
}
