import "server-only";
import { eq, sql } from "drizzle-orm";
import { reviews } from "@/db/schema";
import type { AppDb } from "@/db/types";
import { recomputeRating } from "@/server/reviews";

// Account deletion (Implementation Plan phase 7.3). Testable: the database is an argument.
// Deleting the neon_auth."user" row cascades to sessions, accounts, cart, wishlist and reviews;
// orders and refunds keep their rows with user_id = null (accounting and tax records must stay).

export async function deleteAccountCore(db: AppDb, userId: string) {
  return db.transaction(async (tx) => {
    const reviewed = await tx.select({ productId: reviews.productId }).from(reviews).where(eq(reviews.userId, userId));
    const gone = await tx.execute<{ id: string }>(sql`delete from neon_auth."user" where id = ${userId} returning id`);
    if (!gone.rows.length) return false;
    // Their reviews went with the row: averages are recomputed from what is left.
    for (const { productId } of reviewed) await recomputeRating(tx, productId);
    return true;
  });
}
