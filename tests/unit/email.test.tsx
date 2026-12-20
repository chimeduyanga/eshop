import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { render } from "@react-email/components";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as s from "@/db/schema";
import type { AppDb } from "@/db/types";
import {
  EbarimtReceiptEmail,
  OrderConfirmationEmail,
  OrderRefundedEmail,
  OrderShippedEmail,
  type OrderEmailData,
} from "@/emails/order-emails";
import { deliverEmail, isUndeliverable, MAX_EMAIL_ATTEMPTS, retryEmails, type OutgoingEmail, type Sender } from "@/server/email-core";

const client = new PGlite({ extensions: { pg_trgm } });
const db = drizzle({ client, schema: s }) as unknown as AppDb;

beforeAll(async () => {
  await client.exec(`create schema neon_auth; create table neon_auth."user" (id uuid primary key, name text not null, email text not null, role text);`);
  await migrate(drizzle({ client, schema: s }), { migrationsFolder: "./drizzle" });
}, 30_000);
beforeEach(async () => {
  await client.exec(`delete from email_messages;`);
});

const order: OrderEmailData = {
  id: 42,
  createdAt: new Date("2026-12-01T10:00:00Z"),
  customerName: "Бат Болд",
  items: [{ name: "Ноосон цамц", options: "Oat · M", qty: 2, unitPriceMnt: 120_000 }],
  subtotalMnt: 240_000,
  shippingMnt: 7_000,
  taxMnt: 0,
  totalMnt: 247_000,
  refundedMnt: 0,
  shippingMethod: "standard",
  address: { name: "Бат Болд", phone: "99112233", city: "Улаанбаатар", district: "Хан-Уул", khoroo: "15-р хороо", line1: "12-р байр" },
  carrier: "Монгол Шуудан",
  trackingNumber: "MN123456",
};
const APP = "https://maison.test";

const msg = (key: string, to = "bat@gmail.com"): OutgoingEmail => ({
  key,
  kind: "confirmation",
  to,
  subject: "ORD-42 захиалга баталгаажлаа",
  react: <OrderConfirmationEmail order={order} appUrl={APP} />,
});
const row = async (key: string) =>
  (await client.query<{ status: string; attempts: number; error: string | null; provider_id: string | null }>(`select status, attempts, error, provider_id from email_messages where key = $1`, [key])).rows[0];
const age = (key: string) => client.query(`update email_messages set updated_at = now() - interval '5 minutes' where key = $1`, [key]);

describe("deliverEmail", () => {
  it("sends once per key, even when triggered twice in parallel", async () => {
    const send = vi.fn<Sender>(async () => ({ id: "re_1" }));
    const results = await Promise.all([deliverEmail({ db, send }, msg("k1")), deliverEmail({ db, send }, msg("k1"))]);
    expect(results.sort()).toEqual(["duplicate", "sent"]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({ to: "bat@gmail.com", idempotencyKey: "k1" });
    expect(send.mock.calls[0][0].html).toContain("ORD-42");
    expect(send.mock.calls[0][0].text).toContain("Ноосон цамц");
    expect(await row("k1")).toMatchObject({ status: "sent", attempts: 1, provider_id: "re_1" });
    expect(await deliverEmail({ db, send }, msg("k1"))).toBe("duplicate");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("never emails test addresses", async () => {
    const send = vi.fn<Sender>(async () => ({ id: "x" }));
    expect(await deliverEmail({ db, send }, msg("k2", "E2E-user@Example.com"))).toBe("skipped");
    expect(send).not.toHaveBeenCalled();
    expect(await row("k2")).toMatchObject({ status: "skipped", error: "test address" });
    for (const a of ["a@example.org", "b@shop.test", "c@x.invalid", "d@localhost", "e@sub.example.net"]) expect(isUndeliverable(a)).toBe(true);
    for (const a of ["a@gmail.com", "b@example.mn", "c@myexample.com"]) expect(isUndeliverable(a)).toBe(false);
  });

  it("without a Resend key the message is recorded as skipped", async () => {
    expect(await deliverEmail({ db, send: null }, msg("k3"))).toBe("skipped");
    expect(await row("k3")).toMatchObject({ status: "skipped", error: "RESEND_API_KEY not set" });
  });

  it("a failure is retried by the cron and stops after the attempt limit", async () => {
    const failing = vi.fn<Sender>(async () => ({ error: "rate limited" }));
    expect(await deliverEmail({ db, send: failing }, msg("k4"))).toBe("failed");
    expect(await row("k4")).toMatchObject({ status: "failed", attempts: 1, error: "rate limited" });

    // Too fresh for the cron.
    expect(await retryEmails({ db, send: failing }, async () => msg("k4"))).toBe(0);
    expect(failing).toHaveBeenCalledTimes(1);

    for (let i = 2; i <= MAX_EMAIL_ATTEMPTS; i++) {
      await age("k4");
      await retryEmails({ db, send: failing }, async () => msg("k4"));
    }
    expect(await row("k4")).toMatchObject({ status: "failed", attempts: MAX_EMAIL_ATTEMPTS });
    await age("k4");
    await retryEmails({ db, send: failing }, async () => msg("k4"));
    expect(failing).toHaveBeenCalledTimes(MAX_EMAIL_ATTEMPTS);
  });

  it("the cron sends a failed message once the provider recovers", async () => {
    await deliverEmail({ db, send: async () => ({ error: "down" }) }, msg("k5"));
    await age("k5");
    const ok = vi.fn<Sender>(async () => ({ id: "re_5" }));
    expect(await retryEmails({ db, send: ok }, async () => msg("k5"))).toBe(1);
    expect(await row("k5")).toMatchObject({ status: "sent", attempts: 2, error: null });
  });

  it("a thrown send is recorded as failed", async () => {
    expect(await deliverEmail({ db, send: async () => { throw new Error("network"); } }, msg("k6"))).toBe("failed");
    expect(await row("k6")).toMatchObject({ status: "failed", error: "network" });
  });

  it("a message that cannot be rebuilt (receipt) is closed for good", async () => {
    await deliverEmail({ db, send: async () => ({ error: "down" }) }, msg("k7"));
    await age("k7");
    const ok = vi.fn<Sender>(async () => ({ id: "x" }));
    expect(await retryEmails({ db, send: ok }, async () => null)).toBe(0);
    expect(await row("k7")).toMatchObject({ status: "failed", attempts: MAX_EMAIL_ATTEMPTS, error: "cannot be rebuilt" });
    expect(ok).not.toHaveBeenCalled();
  });
});

describe("templates", () => {
  it("shipped email shows carrier and tracking number", async () => {
    const text = await render(<OrderShippedEmail order={order} appUrl={APP} />, { plainText: true });
    expect(text).toContain("ORD-42");
    expect(text).toContain("Монгол Шуудан");
    expect(text).toContain("MN123456");
    expect(text).toContain(`${APP}/account/orders/42`);
  });

  it("refund email shows the refunded amount", async () => {
    const text = await render(<OrderRefundedEmail order={order} amountMnt={50_000} appUrl={APP} />, { plainText: true });
    expect(text).toMatch(/50[,\s ]?000/);
  });

  it("receipt email shows the lottery number and ДДТД", async () => {
    const html = await render(<EbarimtReceiptEmail orderId={42} ddtd="DDTD-1" lottery="AB 12345678" amountMnt={247_000} appUrl={APP} />);
    expect(html).toContain("AB 12345678");
    expect(html).toContain("DDTD-1");
  });
});
