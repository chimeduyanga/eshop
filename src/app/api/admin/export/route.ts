import { and, asc, gte, lt, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { getUser, isAdmin } from "@/lib/auth/server";
import { TIME_ZONE } from "@/lib/constants";
import { ordersCsv } from "@/lib/orders-csv";

// GET /api/admin/export?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive, Ulaanbaatar days). Admin only.
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: NextRequest) {
  if (!isAdmin(await getUser())) return Response.json({ error: "Not found" }, { status: 404 });
  const p = req.nextUrl.searchParams;
  const from = p.get("from") ?? "";
  const to = p.get("to") ?? "";
  if (!DAY.test(from) || !DAY.test(to) || from > to) return Response.json({ error: "from/to: YYYY-MM-DD, from ≤ to" }, { status: 400 });
  if (Date.parse(to) - Date.parse(from) > 366 * 864e5) return Response.json({ error: "Хамгийн ихдээ 1 жил" }, { status: 400 });

  const rows = await db
    .select({
      id: orders.id,
      createdAt: orders.createdAt,
      status: orders.status,
      email: orders.email,
      phone: orders.phone,
      subtotalMnt: orders.subtotalMnt,
      shippingMnt: orders.shippingMnt,
      taxMnt: orders.taxMnt,
      totalMnt: orders.totalMnt,
      refundedMnt: orders.refundedMnt,
      paidAt: sql<Date | null>`(select max(p.paid_at) from payments p where p.order_id = "orders"."id" and p.paid_at is not null)`.mapWith((v) => (v ? new Date(v) : null)),
      ddtd: sql<string | null>`(select r.ddtd from ebarimt_receipts r where r.order_id = "orders"."id" and r.status = 'issued' order by r.id desc limit 1)`,
    })
    .from(orders)
    .where(
      and(
        gte(orders.createdAt, sql`(${from}::date)::timestamp at time zone ${TIME_ZONE}`),
        lt(orders.createdAt, sql`(${to}::date + 1)::timestamp at time zone ${TIME_ZONE}`),
      ),
    )
    .orderBy(asc(orders.createdAt))
    .limit(50_000);

  return new Response(ordersCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="maison-orders-${from}_${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
