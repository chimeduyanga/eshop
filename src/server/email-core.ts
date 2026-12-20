import "server-only";
import type { ReactElement } from "react";
import { render } from "@react-email/components";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { emailMessages, type EmailStatus } from "@/db/schema";
import type { AppDb } from "@/db/types";

// Outgoing email, once per `key` (phase 9). The row is written BEFORE sending, the send carries the same key as
// Resend's Idempotency-Key, and failures are retried by the cron — so a crash, a double trigger or a retry never
// sends twice. Only metadata is stored (to, kind, status), never the body: receipts carry the eBarimt lottery number,
// which must not be stored.

export type OutgoingEmail = { key: string; kind: string; orderId?: number | null; to: string; subject: string; react: ReactElement };
export type SendMessage = { to: string; subject: string; html: string; text: string; idempotencyKey: string };
export type Sender = (m: SendMessage) => Promise<{ id: string } | { error: string }>;
export type EmailDeps = { db: AppDb; send: Sender | null };

export const MAX_EMAIL_ATTEMPTS = 5;
/** Test and documentation domains are never emailed (the e2e accounts use @example.com). */
export const isUndeliverable = (to: string) => /@(?:[^@]+\.)?(?:example\.(?:com|org|net)|test|invalid|localhost)$/i.test(to.trim());

export type DeliverOutcome = "sent" | "skipped" | "failed" | "duplicate";

export async function deliverEmail(deps: EmailDeps, m: OutgoingEmail): Promise<DeliverOutcome> {
  const { db } = deps;
  const to = m.to.trim().toLowerCase();
  const inserted = await db
    .insert(emailMessages)
    .values({ key: m.key, kind: m.kind, orderId: m.orderId ?? null, to })
    .onConflictDoNothing({ target: emailMessages.key })
    .returning({ id: emailMessages.id });
  if (!inserted.length) {
    const [existing] = await db.select({ status: emailMessages.status }).from(emailMessages).where(eq(emailMessages.key, m.key));
    if (!existing || existing.status === "sent" || existing.status === "skipped") return "duplicate";
  }

  const finish = (status: EmailStatus, patch: { error?: string | null; providerId?: string | null } = {}) =>
    db
      .update(emailMessages)
      .set({ status, error: patch.error ?? null, providerId: patch.providerId ?? null, sentAt: status === "sent" ? sql`now()` : null, updatedAt: sql`now()` })
      .where(eq(emailMessages.key, m.key));

  if (isUndeliverable(to)) {
    await finish("skipped", { error: "test address" });
    return "skipped";
  }
  if (!deps.send) {
    await finish("skipped", { error: "RESEND_API_KEY not set" });
    console.info(`[email] ${m.kind} ${m.key}: not sent (no RESEND_API_KEY)`);
    return "skipped";
  }

  // Claim an attempt; a row that is already sent, skipped or out of attempts is left alone.
  const [claimed] = await db
    .update(emailMessages)
    .set({ attempts: sql`${emailMessages.attempts} + 1`, status: "pending", updatedAt: sql`now()` })
    .where(and(eq(emailMessages.key, m.key), inArray(emailMessages.status, ["pending", "failed"]), lt(emailMessages.attempts, MAX_EMAIL_ATTEMPTS)))
    .returning({ attempts: emailMessages.attempts });
  if (!claimed) return "duplicate";

  try {
    const [html, text] = await Promise.all([render(m.react), render(m.react, { plainText: true })]);
    const r = await deps.send({ to, subject: m.subject, html, text, idempotencyKey: m.key });
    if ("id" in r) {
      await finish("sent", { providerId: r.id });
      return "sent";
    }
    await finish("failed", { error: r.error.slice(0, 300) });
  } catch (e) {
    await finish("failed", { error: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
  }
  console.warn(`[email] ${m.kind} ${m.key}: send failed (attempt ${claimed.attempts}), the cron retries`);
  return "failed";
}

/**
 * Cron: retries messages that failed (or were left pending by a crash) at least 2 minutes ago. `rebuild` recreates
 * the message from the database; it returns null when that is impossible (the receipt email: its lottery number is
 * gone by design), and such a row is closed for good.
 */
export async function retryEmails(deps: EmailDeps, rebuild: (row: { key: string; kind: string; orderId: number | null }) => Promise<OutgoingEmail | null>, limit = 20) {
  const rows = await deps.db
    .select({ key: emailMessages.key, kind: emailMessages.kind, orderId: emailMessages.orderId })
    .from(emailMessages)
    .where(and(inArray(emailMessages.status, ["pending", "failed"]), lt(emailMessages.attempts, MAX_EMAIL_ATTEMPTS), lt(emailMessages.updatedAt, sql`now() - interval '2 minutes'`)))
    .orderBy(emailMessages.updatedAt)
    .limit(limit);
  let sent = 0;
  for (const row of rows) {
    const m = await rebuild(row).catch(() => null);
    if (!m) {
      await deps.db
        .update(emailMessages)
        .set({ status: "failed", attempts: MAX_EMAIL_ATTEMPTS, error: "cannot be rebuilt", updatedAt: sql`now()` })
        .where(eq(emailMessages.key, row.key));
      continue;
    }
    if ((await deliverEmail(deps, m)) === "sent") sent++;
  }
  return sent;
}
