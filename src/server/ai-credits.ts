import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { aiUsage } from "@/db/schema";
import type { AppDb } from "@/db/types";
import { TIME_ZONE } from "@/lib/constants";

// Free AI messages per Fingerprint visitor per Ulaanbaatar day (table ai_usage, one row per visitor/feature/day).
// A credit is taken in ONE statement before the model is called, so parallel requests can never overspend:
// INSERT … ON CONFLICT DO UPDATE … WHERE count < limit locks the row; a request that finds it full gets no row back.

const today = sql`(now() at time zone ${TIME_ZONE})::date`;
const row = (visitorId: string, feature: string) => and(eq(aiUsage.visitorId, visitorId), eq(aiUsage.feature, feature), eq(aiUsage.day, today));

export async function creditsLeft(db: AppDb, visitorId: string, feature: string, limit: number) {
  const [r] = await db.select({ count: aiUsage.count }).from(aiUsage).where(row(visitorId, feature));
  return Math.max(0, limit - (r?.count ?? 0));
}

/** Takes one credit. Returns the credits left after it, or null when none were left (nothing is changed then). */
export async function takeCredit(db: AppDb, visitorId: string, feature: string, limit: number): Promise<number | null> {
  if (limit <= 0) return null;
  const [r] = await db
    .insert(aiUsage)
    .values({ visitorId, feature, day: today, count: 1 })
    .onConflictDoUpdate({
      target: [aiUsage.visitorId, aiUsage.feature, aiUsage.day],
      set: { count: sql`${aiUsage.count} + 1` },
      setWhere: sql`${aiUsage.count} < ${limit}`,
    })
    .returning({ count: aiUsage.count });
  return r ? limit - r.count : null;
}

/** Gives a credit back when the model call failed before anything was answered. */
export async function refundCredit(db: AppDb, visitorId: string, feature: string) {
  await db
    .update(aiUsage)
    .set({ count: sql`greatest(${aiUsage.count} - 1, 0)` })
    .where(row(visitorId, feature));
}
