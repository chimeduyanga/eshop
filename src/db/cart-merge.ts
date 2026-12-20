import { sql } from "drizzle-orm";

export const MAX_LINE_QTY = 99; // mirrors src/lib/cart.ts (kept here so this file has no app imports)

/**
 * ONE statement that moves a guest cart's lines into the user's cart (creating it if needed) and deletes the guest cart:
 * quantities of the same variant add up, capped at 99. The DELETE … RETURNING gate makes it run at most once, even if
 * two requests race (the loser deletes nothing, so it inserts nothing). Only an ownerless cart can be merged.
 */
export function mergeGuestCartQuery(userId: string, guestCartId: string) {
  return sql`
    with user_cart as (
      insert into carts (user_id) values (${userId})
      on conflict (user_id) do update set updated_at = now()
      returning id
    ),
    guest_lines as (
      select variant_id, qty from cart_items where cart_id = ${guestCartId}
    ),
    gone as (
      delete from carts where id = ${guestCartId} and user_id is null returning id
    )
    insert into cart_items (cart_id, variant_id, qty)
    select user_cart.id, guest_lines.variant_id, least(guest_lines.qty, ${MAX_LINE_QTY})
    from guest_lines, user_cart
    where exists (select 1 from gone)
    on conflict (cart_id, variant_id) do update set qty = least(cart_items.qty + excluded.qty, ${MAX_LINE_QTY})
  `;
}
