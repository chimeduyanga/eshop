import "server-only";
import { and, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, productVariants } from "@/db/schema";
import { paymentsEnv } from "@/lib/env";
import { CALLBACK_PATH } from "@/lib/verifymn/callback-url";
import { createLiveClient, withCreateRetry } from "@/lib/verifymn/client";
import { createMockClient } from "@/lib/verifymn/mock";
import type { VerifyClient } from "@/lib/verifymn/types";
import { orderNumber } from "@/lib/utils";
import type { CheckoutDeps } from "./checkout";
import { issueReceipt, type EbarimtDeps } from "./ebarimt";
import { sendLowStockAlerts, sendOrderEmail, sendReceiptEmail } from "./email";
import type { MarkPaidResult } from "./payments";

// Wires the testable payment code (checkout.ts, payments.ts, reconcile.ts) to the app's database, env and Verify.MN.

let client: VerifyClient | undefined;
export function verifyClient(): VerifyClient {
  if (client) return client;
  const env = paymentsEnv();
  client = env.VERIFY_MN_MODE === "mock" ? withCreateRetry(createMockClient(db)) : createLiveClient({ apiKey: env.VERIFY_MN_API_KEY! });
  return client;
}

export const isMockPayments = () => paymentsEnv().VERIFY_MN_MODE === "mock";

/** Verify.MN only calls https URLs. Without one (local live testing) we rely on polling + cron. */
export function callbackUrl(orderId: number) {
  const env = paymentsEnv();
  const url = `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}${CALLBACK_PATH}?order=${orderId}`;
  return env.VERIFY_MN_MODE === "mock" || url.startsWith("https://") ? url : undefined;
}

export function paymentDeps(): CheckoutDeps {
  return { db, verify: verifyClient(), callbackUrl, timeoutMs: 10_000 };
}

export const ebarimtEnabled = () => paymentsEnv().EBARIMT_ENABLED;

export function ebarimtDeps(): EbarimtDeps {
  return {
    db,
    verify: verifyClient(),
    // Verify.MN: lottery/QR must not be stored — they go to the customer directly, in the receipt email (never logged).
    deliver: (orderId, r) => sendReceiptEmail(orderId, { lottery: r.lottery, ddtd: r.ddtd, amountMnt: r.amountMnt }),
  };
}

export const callbackSecrets = () => {
  const env = paymentsEnv();
  return [env.VERIFY_MN_CALLBACK_SECRET, env.VERIFY_MN_CALLBACK_SECRET_PREVIOUS];
};

/**
 * One-time side effects after an order is paid (run in after(), never before the 200): confirmation email,
 * low-stock alert, eBarimt. Each is retried by the cron (email_messages, orders.confirmationEmailSentAt,
 * ebarimt_receipts.status) if it fails here.
 */
export async function onOrderPaid(r: MarkPaidResult) {
  if (!r.orderId) return;
  console.info(`[payments] ${orderNumber(r.orderId)} ${r.outcome}`);
  await sendOrderEmail("confirmation", r.orderId);
  const low = await db
    .select({ id: productVariants.id, sku: productVariants.sku, stock: productVariants.stock })
    .from(orderItems)
    .innerJoin(productVariants, eq(productVariants.id, orderItems.variantId))
    .where(and(eq(orderItems.orderId, r.orderId), lte(productVariants.stock, sql`${productVariants.lowStockThreshold}`)));
  if (low.length) {
    console.warn(`[stock] low after ${orderNumber(r.orderId)}: ${low.map((l) => `${l.sku}=${l.stock}`).join(", ")}`);
    await sendLowStockAlerts(low.map((l) => l.id));
  }
  // eBarimt right after payment; anything that fails here is retried by the cron (same key, same body).
  if (ebarimtEnabled()) await issueReceipt(ebarimtDeps(), r.orderId).catch((e) => console.error("[ebarimt] issue failed", e));
}
