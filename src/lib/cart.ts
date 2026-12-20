// Cart / wishlist shapes shared by server and client. No server-only imports.

export const CART_COOKIE = "cart_id";
export const MAX_LINE_QTY = 99;

export type CartLine = {
  variantId: number;
  productId: number;
  slug: string;
  name: string;
  image: string | null;
  /** "Oat · M", or null for single-variant products. */
  options: string | null;
  priceMnt: number;
  compareAtMnt: number | null;
  qty: number;
  stock: number;
  /** False when the product was archived or the variant sold out since it was added. */
  available: boolean;
};

export type Suggestion = {
  id: number;
  slug: string;
  name: string;
  categoryName: string;
  image: string | null;
  priceMnt: number;
  quickAddVariantId: number | null;
};

export type CartView = { lines: CartLine[]; count: number; subtotalMnt: number; suggestions: Suggestion[] };

export type ShopState = {
  /** Server time (ms) this state was read. The client shows whichever of server state / action result is newer. */
  at: number;
  signedIn: boolean;
  cart: CartView;
  /** Product ids; null when signed out (the wishlist needs an account). */
  wishlist: number[] | null;
};

export type ActionResult<T> = ({ ok: true; data: T } | { ok: false; error: string; code?: "AUTH" | "SOLD_OUT" | "NOT_FOUND" | "INVALID"; data?: T }) & {
  /** Server time (ms) the result was read. */
  at: number;
};

/** Same totals the server computes: unavailable lines don't count, quantities above stock count as stock. */
export function cartTotals(lines: CartLine[]) {
  return {
    count: lines.reduce((n, l) => n + l.qty, 0),
    subtotalMnt: lines.filter((l) => l.available).reduce((s, l) => s + l.priceMnt * Math.min(l.qty, l.stock), 0),
  };
}
