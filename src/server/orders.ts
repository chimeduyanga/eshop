import "server-only";
import { and, asc, desc, eq, gt, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { orderEvents, orderItems, orders, products } from "@/db/schema";

/** Route param → order id, or null for anything that isn't a positive integer. */
export function parseOrderId(raw: string) {
  const r = z.coerce.number().int().positive().max(2_147_483_647).safeParse(raw);
  return r.success ? r.data : null;
}

/**
 * An order *only if it belongs to this user*. Ownership is part of the WHERE clause, so another user's
 * order is indistinguishable from a missing one (both → 404).
 */
export async function getOrderForUser(orderId: number, userId: string) {
  const [order] = await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).limit(1);
  if (!order) return null;
  const [items, events] = await Promise.all([
    db
      .select({
        id: orderItems.id,
        productId: orderItems.productId,
        slug: products.slug,
        productActive: sql<boolean>`${products.status} = 'active'`,
        name: orderItems.name,
        options: orderItems.options,
        imageUrl: orderItems.imageUrl,
        unitPriceMnt: orderItems.unitPriceMnt,
        qty: orderItems.qty,
      })
      .from(orderItems)
      .leftJoin(products, eq(products.id, orderItems.productId))
      .where(eq(orderItems.orderId, order.id))
      .orderBy(asc(orderItems.id)),
    // Customer-facing timeline: status and time only (admin notes such as refund bank references stay internal).
    db
      .select({ status: orderEvents.status, at: orderEvents.createdAt })
      .from(orderEvents)
      .where(eq(orderEvents.orderId, order.id))
      .orderBy(asc(orderEvents.createdAt), asc(orderEvents.id)),
  ]);
  return { ...order, items, events };
}
export type CustomerOrder = NonNullable<Awaited<ReturnType<typeof getOrderForUser>>>;

/** The address of the user's latest order, to prefill checkout. */
export async function lastAddress(userId: string) {
  const [o] = await db
    .select({ address: orders.shippingAddress })
    .from(orders)
    .where(and(eq(orders.userId, userId), isNotNull(orders.shippingAddress)))
    .orderBy(desc(orders.createdAt))
    .limit(1);
  return o?.address ?? null;
}

/** The user's newest unpaid order whose stock hold is still running, if any. */
export async function openPendingOrder(userId: string) {
  const [o] = await db
    .select({ id: orders.id, totalMnt: orders.totalMnt })
    .from(orders)
    .where(and(eq(orders.userId, userId), eq(orders.status, "pending"), gt(orders.holdExpiresAt, sql`now()`)))
    .orderBy(desc(orders.createdAt))
    .limit(1);
  return o ?? null;
}

export async function listOrdersForUser(userId: string, limit = 50) {
  return db
    .select({
      id: orders.id,
      status: orders.status,
      totalMnt: orders.totalMnt,
      createdAt: orders.createdAt,
      // Drizzle renders ${orders.id} unqualified ("id") in single-table selects, which would bind to oi.id
      // inside the subquery — so the outer column is qualified explicitly.
      itemCount: sql<number>`(select coalesce(sum(oi.qty), 0)::int from order_items oi where oi.order_id = "orders"."id")`,
      images: sql<string[]>`array(select oi.image_url from order_items oi where oi.order_id = "orders"."id" and oi.image_url is not null order by oi.id limit 3)`,
    })
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt))
    .limit(limit);
}
export type CustomerOrderRow = Awaited<ReturnType<typeof listOrdersForUser>>[number];
