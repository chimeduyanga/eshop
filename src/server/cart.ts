import "server-only";
import { and, asc, eq, isNull, notInArray, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { mergeGuestCartQuery } from "@/db/cart-merge";
import { cartItems, carts, categories, products, productVariants, wishlistItems } from "@/db/schema";
import { getUser } from "@/lib/auth/server";
import { CART_COOKIE, cartTotals, MAX_LINE_QTY, type CartLine, type CartView, type ShopState, type Suggestion } from "@/lib/cart";

// Whose cart is it?
// - Signed in: the user's own cart (carts.user_id), nothing else.
// - Guest: the cart named by the httpOnly cart_id cookie, and only if it has no owner. A cookie can never
//   open a user's cart, so a leaked/forged id only ever reaches another anonymous cart.
// A guest cart is merged into the user's cart the first time we see both (one SQL statement, see mergeGuestCart).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function guestCookie() {
  const id = (await cookies()).get(CART_COOKIE)?.value;
  return id && UUID.test(id) ? id : null;
}

/** Merges a guest cart into the user's cart (see mergeGuestCartQuery). */
export async function mergeGuestCart(userId: string, guestCartId: string) {
  await db.execute(mergeGuestCartQuery(userId, guestCartId));
}

/** The current visitor's cart id, or null if they have none yet. Read-only (safe during render), except the merge. */
export async function currentCartId(userId: string | null) {
  const guest = await guestCookie();
  if (userId) {
    // Cheap check first: a stale cookie (cart already merged) must not cost a write on every page view.
    if (guest && (await db.select({ id: carts.id }).from(carts).where(and(eq(carts.id, guest), isNull(carts.userId))).limit(1)).length) {
      await mergeGuestCart(userId, guest);
    }
    const [row] = await db.select({ id: carts.id }).from(carts).where(eq(carts.userId, userId)).limit(1);
    return row?.id ?? null;
  }
  if (!guest) return null;
  const [row] = await db.select({ id: carts.id }).from(carts).where(and(eq(carts.id, guest), isNull(carts.userId))).limit(1);
  return row?.id ?? null;
}

/** For server actions only (may set the cookie): the visitor's cart id, created on first use. */
export async function ensureCartId() {
  const user = await getUser();
  const existing = await currentCartId(user?.id ?? null);
  if (user && (await guestCookie())) (await cookies()).delete(CART_COOKIE); // merged (or stale): forget it
  if (existing) return { cartId: existing, userId: user?.id ?? null };
  if (user) {
    const [row] = await db
      .insert(carts)
      .values({ userId: user.id })
      .onConflictDoUpdate({ target: carts.userId, set: { updatedAt: sql`now()` } })
      .returning({ id: carts.id });
    return { cartId: row.id, userId: user.id };
  }
  const [row] = await db.insert(carts).values({}).returning({ id: carts.id });
  (await cookies()).set(CART_COOKIE, row.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return { cartId: row.id, userId: null };
}

/* ---------- Reading ---------- */

const image = sql<string | null>`(select m.url from product_media m where m.product_id = "products"."id" and m.type = 'image' order by m.position limit 1)`;

export async function getCartView(cartId: string | null): Promise<CartView> {
  if (!cartId) return { lines: [], count: 0, subtotalMnt: 0, suggestions: await suggestionsFor([]) };
  const rows = await db
    .select({
      variantId: productVariants.id,
      productId: products.id,
      categoryId: products.categoryId,
      slug: products.slug,
      name: products.name,
      status: products.status,
      colors: products.colors,
      image,
      color: productVariants.color,
      size: productVariants.size,
      priceMnt: productVariants.priceMnt,
      compareAtMnt: productVariants.compareAtMnt,
      stock: productVariants.stock,
      qty: cartItems.qty,
    })
    .from(cartItems)
    .innerJoin(productVariants, eq(productVariants.id, cartItems.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(cartItems.createdAt), asc(productVariants.id));

  const lines: CartLine[] = rows.map((r) => ({
    variantId: r.variantId,
    productId: r.productId,
    slug: r.slug,
    name: r.name,
    image: r.colors.find((c) => c.name === r.color)?.image ?? r.image,
    options: [r.color, r.size].filter(Boolean).join(" · ") || null,
    priceMnt: r.priceMnt,
    compareAtMnt: r.compareAtMnt,
    qty: r.qty,
    stock: r.stock,
    available: r.status === "active" && r.stock > 0,
  }));
  return {
    lines,
    ...cartTotals(lines),
    suggestions: await suggestionsFor([...new Set(rows.map((r) => r.categoryId))], [...new Set(rows.map((r) => r.productId))]),
  };
}

/** "Complete the look": up to 3 active products from the cart's categories (or top-rated), not already in the cart. */
async function suggestionsFor(categoryIds: number[], excludeProductIds: number[] = []): Promise<Suggestion[]> {
  const variantsOf = sql<{ id: number; stock: number }[]>`(select coalesce(json_agg(json_build_object('id', v.id, 'stock', v.stock) order by v.position), '[]') from product_variants v where v.product_id = "products"."id")`;
  const rows = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      categoryName: categories.name,
      image,
      priceMnt: sql<number>`(select min(v.price_mnt) from product_variants v where v.product_id = "products"."id")`,
      variants: variantsOf,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.status, "active"), excludeProductIds.length ? notInArray(products.id, excludeProductIds) : undefined))
    .orderBy(
      categoryIds.length ? sql`(${products.categoryId} in (${sql.join(categoryIds.map((c) => sql`${c}`), sql`, `)})) desc` : sql`1`,
      sql`${products.ratingAvg} desc`,
      asc(products.position),
    )
    .limit(3);
  return rows.map(({ variants, ...r }) => ({
    ...r,
    // One-tap add only when there is nothing to choose (a single variant) and it is in stock.
    quickAddVariantId: variants.length === 1 && variants[0].stock > 0 ? variants[0].id : null,
  }));
}

/** Everything the shop chrome needs about this visitor: sign-in state, cart, wishlist. Request-time (reads cookies). */
export async function getShopState(): Promise<ShopState> {
  const user = await getUser();
  const cart = await getCartView(await currentCartId(user?.id ?? null));
  const wishlist = user
    ? (await db.select({ productId: wishlistItems.productId }).from(wishlistItems).where(eq(wishlistItems.userId, user.id))).map((r) => r.productId)
    : null;
  return { at: Date.now(), signedIn: !!user, cart, wishlist };
}

/* ---------- Writing (called from server actions) ---------- */

export type CartError = "NOT_FOUND" | "SOLD_OUT";

/** Adds qty of a variant (merging with an existing line); the line is capped at stock and 99. */
export async function addLine(cartId: string, variantId: number, qty: number): Promise<CartError | null> {
  const [v] = await db
    .select({ stock: productVariants.stock })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(eq(productVariants.id, variantId), eq(products.status, "active")))
    .limit(1);
  if (!v) return "NOT_FOUND";
  if (v.stock <= 0) return "SOLD_OUT";
  const cap = Math.min(MAX_LINE_QTY, v.stock);
  await db
    .insert(cartItems)
    .values({ cartId, variantId, qty: Math.min(qty, cap) })
    .onConflictDoUpdate({
      target: [cartItems.cartId, cartItems.variantId],
      set: { qty: sql`least(${cartItems.qty} + excluded.qty, ${cap})` },
    });
  await touch(cartId);
  return null;
}

/** Sets a line's quantity (0 removes it); capped at stock and 99. */
export async function setLineQty(cartId: string, variantId: number, qty: number) {
  if (qty <= 0) {
    await db.delete(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId)));
  } else {
    const [v] = await db.select({ stock: productVariants.stock }).from(productVariants).where(eq(productVariants.id, variantId)).limit(1);
    const capped = Math.max(1, Math.min(qty, MAX_LINE_QTY, v?.stock ?? MAX_LINE_QTY));
    await db.update(cartItems).set({ qty: capped }).where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId)));
  }
  await touch(cartId);
}

const touch = (cartId: string) => db.update(carts).set({ updatedAt: sql`now()` }).where(eq(carts.id, cartId));

/* ---------- Wishlist ---------- */

export async function toggleWishlistItem(userId: string, productId: number) {
  const removed = await db
    .delete(wishlistItems)
    .where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.productId, productId)))
    .returning({ productId: wishlistItems.productId });
  if (removed.length === 0) {
    const [p] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, productId), eq(products.status, "active"))).limit(1);
    if (p) await db.insert(wishlistItems).values({ userId, productId }).onConflictDoNothing();
  }
  const rows = await db.select({ productId: wishlistItems.productId }).from(wishlistItems).where(eq(wishlistItems.userId, userId));
  return rows.map((r) => r.productId);
}

export async function wishlistProductIds(userId: string) {
  const rows = await db.select({ productId: wishlistItems.productId }).from(wishlistItems).where(eq(wishlistItems.userId, userId)).orderBy(asc(wishlistItems.createdAt));
  return rows.map((r) => r.productId);
}

