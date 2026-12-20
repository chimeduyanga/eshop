import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { onOrderPaid, paymentDeps } from "@/server/payment-service";
import { currentPayment, isFirstPaid, refreshPayment } from "@/server/payments";
import { parseOrderId } from "@/server/orders";
import { rateLimit } from "@/server/ratelimit";

// Polled every 3 s by the pay page while it is visible. Owner only; rate limited; the Verify.MN call itself is
// throttled per invoice (3 s) inside refreshPayment, however many tabs or users poll.

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, ctx: RouteContext<"/api/payments/[orderId]/status">) {
  const user = await getUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  const orderId = parseOrderId((await ctx.params).orderId);
  if (!orderId) return json({ error: "not found" }, 404);
  if (!(await rateLimit(db, `status:${user.id}`, 60, 60))) return json({ error: "rate limited" }, 429);

  const read = async () =>
    (
      await db
        .select({ status: orders.status, holdExpiresAt: orders.holdExpiresAt })
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.userId, user.id)))
    )[0];
  const before = await read();
  if (!before) return json({ error: "not found" }, 404); // someone else's order looks like a missing one

  let payment = await currentPayment(db, orderId);
  if (payment?.status === "open" && (before.status === "pending" || before.status === "cancelled")) {
    const r = await refreshPayment(paymentDeps(), payment.id, { source: "poll", timeoutMs: 2_500 });
    if (r.checked && "paid" in r && r.paid && isFirstPaid(r.paid)) {
      const paid = r.paid;
      after(() => onOrderPaid(paid));
    }
    payment = await currentPayment(db, orderId);
  }
  const order = (await read())!;
  return json({ orderStatus: order.status, paymentStatus: payment?.status ?? null, holdExpiresAt: order.holdExpiresAt });
}
