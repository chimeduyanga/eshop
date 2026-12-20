"use server";

import { z } from "zod";
import { getUser } from "@/lib/auth/server";
import type { ActionResult, CartView } from "@/lib/cart";
import { MAX_LINE_QTY } from "@/lib/cart";
import { addLine, ensureCartId, getCartView, setLineQty, toggleWishlistItem } from "@/server/cart";

// Server actions are public endpoints: every input is validated here and ownership comes from the
// session/cookie on the server, never from the client. `at` (server time after the read) lets the client
// order results against server-rendered state.

const variantId = z.number().int().positive().max(2_147_483_647);
const qty = z.number().int().min(0).max(MAX_LINE_QTY);

const MESSAGES = {
  NOT_FOUND: "Энэ бараа одоо худалдаалагдахгүй байна.",
  SOLD_OUT: "Уучлаарай, энэ бараа дууссан.",
  INVALID: "Буруу хүсэлт.",
} as const;
const invalid = () => ({ ok: false as const, code: "INVALID" as const, error: MESSAGES.INVALID, at: Date.now() });

export async function addToCart(input: { variantId: number; qty: number }): Promise<ActionResult<CartView>> {
  const parsed = z.object({ variantId, qty: qty.min(1) }).safeParse(input);
  if (!parsed.success) return invalid();
  const { cartId } = await ensureCartId();
  const err = await addLine(cartId, parsed.data.variantId, parsed.data.qty);
  const data = await getCartView(cartId);
  const at = Date.now();
  return err ? { ok: false, code: err, error: MESSAGES[err], data, at } : { ok: true, data, at };
}

export async function updateCartLine(input: { variantId: number; qty: number }): Promise<ActionResult<CartView>> {
  const parsed = z.object({ variantId, qty }).safeParse(input);
  if (!parsed.success) return invalid();
  const { cartId } = await ensureCartId();
  await setLineQty(cartId, parsed.data.variantId, parsed.data.qty);
  const data = await getCartView(cartId);
  return { ok: true, data, at: Date.now() };
}

export async function toggleWishlist(input: { productId: number }): Promise<ActionResult<number[]>> {
  const parsed = z.object({ productId: variantId }).safeParse(input);
  if (!parsed.success) return invalid();
  const user = await getUser();
  if (!user) return { ok: false, code: "AUTH", error: "Хадгалахын тулд нэвтэрнэ үү.", at: Date.now() };
  const data = await toggleWishlistItem(user.id, parsed.data.productId);
  return { ok: true, data, at: Date.now() };
}
