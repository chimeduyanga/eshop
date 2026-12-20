import { after } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { RAW_URL_HEADER, rawQueryParam } from "@/lib/verifymn/callback-url";
import { rawPathAndQuery, SIGNATURE_HEADER, verifySignature } from "@/lib/verifymn/signature";
import { callbackSecrets, onOrderPaid, paymentDeps } from "@/server/payment-service";
import { isFirstPaid, logPaymentEvent, refreshPayment } from "@/server/payments";

// Verify.MN "qpayInvoicePaid" callback: GET <our callbackUrl>&invoiceId=…&status=PAID&amount=…&paidAt=…
// with x-verify-signature. Must answer 2xx within 3 s; non-2xx is retried at 1, 5, 30 min and 2 h.
//
// The callback is only a hint. We (1) check the signature over the raw path+query, (2) find the invoice in our DB,
// (3) ask Verify.MN for the invoice ourselves (1.5 s), and only then (4) markPaid with Verify.MN's amount.
// If (3) fails we answer 503 so Verify.MN retries; the poll and the cron also cover it.

const text = (body: string, status: number) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  // proxy.ts puts the URL as sent into RAW_URL_HEADER; request.url here has a re-serialized query (see next.config.ts).
  const raw = request.headers.get(RAW_URL_HEADER) ?? rawPathAndQuery(request.url);
  const sig = verifySignature(request.headers.get(SIGNATURE_HEADER), raw, callbackSecrets());
  if (!sig.ok) {
    // Never log the signature itself or the secret.
    await logPaymentEvent(db, { source: "callback", type: "bad_signature", error: sig.reason });
    return text("invalid signature", 401);
  }

  // Read from the signed string itself, so what we act on is exactly what Verify.MN signed.
  const invoiceId = rawQueryParam(raw, "invoiceId");
  if (!invoiceId || invoiceId.length > 128) return text("missing invoiceId", 400);

  const [p] = await db.select({ id: payments.id, status: payments.status, orderId: payments.orderId }).from(payments).where(eq(payments.invoiceId, invoiceId));
  if (!p) {
    await logPaymentEvent(db, { invoiceId, source: "callback", type: "unknown_invoice", error: "callback for an invoice we don't have" });
    return text("ok", 200); // not ours: stop the retries
  }
  if (p.status !== "open") return text("ok", 200); // already handled (duplicate callback, or poll/cron got there first)

  const r = await refreshPayment(paymentDeps(), p.id, { source: "callback", force: true, timeoutMs: 1_500 });
  if (!r.checked) return text("ok", 200); // another request just settled it
  if ("error" in r) return text("could not confirm, retry later", 503);
  if (r.status === "OPEN") return text("not paid yet", 503); // Verify.MN doesn't see it as paid yet: let it retry
  if (r.paid && isFirstPaid(r.paid)) {
    const paid = r.paid;
    after(() => onOrderPaid(paid));
  }
  return text("ok", 200);
}
