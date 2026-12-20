import "server-only";
import { and, eq, exists, inArray, ne, sql } from "drizzle-orm";
import { orderEvents, orderItems, orders, products, reviews } from "@/db/schema";
import type { AppDb } from "@/db/types";
import { authorDisplayName, reviewInput, type ReviewInput } from "@/lib/review";

// Reviews (Implementation Plan phase 7.1). Testable: the database is an argument.
// Only verified buyers: the user has an order with this product that was delivered (a `delivered` event)
// and was not refunded in full. One review per user and product; posting again edits it.

/** Of these products, the ones this user may review. */
export async function reviewableProductIds(db: AppDb, userId: string, productIds: number[]) {
  if (!productIds.length) return new Set<number>();
  const rows = await db
    .selectDistinct({ productId: orderItems.productId })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(
      and(
        eq(orders.userId, userId),
        inArray(orderItems.productId, productIds),
        ne(orders.status, "refunded"),
        exists(db.select({ x: sql`1` }).from(orderEvents).where(and(eq(orderEvents.orderId, orders.id), eq(orderEvents.status, "delivered")))),
      ),
    );
  return new Set(rows.map((r) => r.productId!));
}

export const canReview = async (db: AppDb, userId: string, productId: number) => (await reviewableProductIds(db, userId, [productId])).has(productId);

export async function myReview(db: AppDb, userId: string, productId: number) {
  const [r] = await db
    .select({ rating: reviews.rating, title: reviews.title, body: reviews.body })
    .from(reviews)
    .where(and(eq(reviews.userId, userId), eq(reviews.productId, productId)));
  return r ?? null;
}

/** Average (one decimal) and count from the reviews themselves, never incremented by hand. */
export async function recomputeRating(db: AppDb, productId: number) {
  await db
    .update(products)
    .set({
      ratingAvg: sql`coalesce((select round(avg(r.rating)::numeric, 1)::real from ${reviews} r where r.product_id = ${productId}), 0)`,
      ratingCount: sql`(select count(*)::int from ${reviews} r where r.product_id = ${productId})`,
    })
    .where(eq(products.id, productId));
}

export type ReviewResult = { ok: true; edited: boolean } | { ok: false; error: string };

export async function submitReviewCore(db: AppDb, user: { id: string; name?: string | null }, raw: ReviewInput): Promise<ReviewResult> {
  const parsed = reviewInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { productId, rating, title, body } = parsed.data;
  if (!(await canReview(db, user.id, productId))) return { ok: false, error: "Зөвхөн хүргэгдсэн захиалгадаа байгаа бараанд сэтгэгдэл бичих боломжтой." };

  return db.transaction(async (tx) => {
    const existed = await myReview(tx, user.id, productId);
    await tx
      .insert(reviews)
      .values({ productId, userId: user.id, authorName: authorDisplayName(user.name), rating, title, body })
      .onConflictDoUpdate({ target: [reviews.userId, reviews.productId], set: { rating, title, body, authorName: authorDisplayName(user.name) } });
    await recomputeRating(tx, productId);
    return { ok: true as const, edited: !!existed };
  });
}
