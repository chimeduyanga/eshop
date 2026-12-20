import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders, payments } from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { paymentsEnv } from "@/lib/env";
import { payMockInvoice } from "@/lib/verifymn/mock";
import { rawPathAndQuery, SIGNATURE_HEADER, signatureHeader } from "@/lib/verifymn/signature";

// Development only (ASSUMPTION T3): plays the customer paying a mock invoice, then plays Verify.MN sending the
// signed callback — through the real callback route, signature check and status GET.
// 404 unless VERIFY_MN_MODE=mock (which env.ts refuses in production). `?callback=0` skips the callback,
// to exercise the "callback never arrives" path (poll / cron).

const notFound = () => new Response("not found", { status: 404 });

export async function POST(request: Request, ctx: RouteContext<"/api/dev/mock-pay/[invoiceId]">) {
  const env = paymentsEnv();
  if (env.VERIFY_MN_MODE !== "mock" || env.VERCEL_ENV === "production") return notFound();
  const user = await getUser();
  if (!user) return new Response("unauthorized", { status: 401 });
  const { invoiceId } = await ctx.params;

  // Only the order's owner can "pay" it (keeps the dev tool from touching other people's test orders).
  const [mine] = await db
    .select({ id: payments.id })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(and(eq(payments.invoiceId, invoiceId), eq(orders.userId, user.id)));
  if (!mine) return notFound();

  const inv = await payMockInvoice(db, invoiceId);
  if (!inv) return Response.json({ paid: false, error: "invoice is not open" }, { status: 409 });

  const sendCallback = new URL(request.url).searchParams.get("callback") !== "0";
  if (!sendCallback || !inv.callbackUrl) return Response.json({ paid: true, callback: null });

  // Same request Verify.MN would send, aimed at this server (the stored URL may name another port).
  const target = new URL(inv.callbackUrl);
  target.searchParams.append("invoiceId", inv.invoiceId);
  target.searchParams.append("status", "PAID");
  target.searchParams.append("amount", String(inv.amountMnt));
  target.searchParams.append("paidAt", (inv.paidAt ?? new Date()).toISOString());
  const url = new URL(rawPathAndQuery(target.href), new URL(request.url).origin).href;
  const res = await fetch(url, {
    headers: { [SIGNATURE_HEADER]: signatureHeader(env.VERIFY_MN_CALLBACK_SECRET, rawPathAndQuery(url)) },
    cache: "no-store",
  });
  return Response.json({ paid: true, callback: res.status });
}
