// Phase 4 acceptance (SQL level): a guest cart merges into the user's cart on sign-in — duplicates add up, ≤ 99,
// at most once, and a cart that belongs to someone can never be merged. Runs the real migrations on PGlite.
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mergeGuestCartQuery } from "@/db/cart-merge";
import * as s from "@/db/schema";

const USER = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const GUEST = "10000000-0000-4000-8000-000000000001";

const client = new PGlite({ extensions: { pg_trgm } });
const db = drizzle({ client, schema: s });
const q = async <T>(text: string, params: unknown[] = []) => (await client.query<T>(text, params)).rows;
let v1: number, v2: number, v3: number;

beforeAll(async () => {
  await client.exec(`create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, name text not null, email text not null, role text);
    insert into neon_auth."user" values ('${USER}', 'U', 'u@example.com', null), ('${OTHER}', 'O', 'o@example.com', null);`);
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [cat] = await q<{ id: number }>(`insert into categories (slug, name, image_url) values ('c', 'C', '/x.svg') returning id`);
  const [p] = await q<{ id: number }>(`insert into products (slug, name, category_id, status) values ('p', 'P', $1, 'active') returning id`, [cat.id]);
  const vs = await q<{ id: number }>(
    `insert into product_variants (product_id, sku, size, price_mnt, stock) values ($1, 'A', 'S', 1000, 500), ($1, 'B', 'M', 1000, 500), ($1, 'C', 'L', 1000, 500) returning id`,
    [p.id],
  );
  [v1, v2, v3] = vs.map((v) => v.id);
}, 30_000);

beforeEach(async () => {
  await client.exec(`delete from carts`);
});

async function cartOf(userId: string) {
  return q<{ variant_id: number; qty: number }>(
    `select ci.variant_id, ci.qty from cart_items ci join carts c on c.id = ci.cart_id where c.user_id = $1 order by ci.variant_id`,
    [userId],
  );
}
async function guestCart(lines: [number, number][], owner: string | null = null) {
  await client.query(`insert into carts (id, user_id) values ($1, $2)`, [GUEST, owner]);
  for (const [variant, qty] of lines) await client.query(`insert into cart_items (cart_id, variant_id, qty) values ($1, $2, $3)`, [GUEST, variant, qty]);
}

describe("mergeGuestCartQuery", () => {
  it("moves a guest's 2 items into a user who had no cart, and deletes the guest cart", async () => {
    await guestCart([[v1, 1], [v2, 2]]);
    await db.execute(mergeGuestCartQuery(USER, GUEST));
    expect(await cartOf(USER)).toEqual([{ variant_id: v1, qty: 1 }, { variant_id: v2, qty: 2 }]);
    expect(await q(`select 1 from carts where id = $1`, [GUEST])).toHaveLength(0);
  });

  it("adds quantities of the same variant and keeps the user's other lines", async () => {
    await client.query(`insert into carts (user_id) values ($1)`, [USER]);
    await client.query(`insert into cart_items (cart_id, variant_id, qty) select id, $2, 3 from carts where user_id = $1`, [USER, v1]);
    await client.query(`insert into cart_items (cart_id, variant_id, qty) select id, $2, 1 from carts where user_id = $1`, [USER, v3]);
    await guestCart([[v1, 2], [v2, 1]]);
    await db.execute(mergeGuestCartQuery(USER, GUEST));
    expect(await cartOf(USER)).toEqual([{ variant_id: v1, qty: 5 }, { variant_id: v2, qty: 1 }, { variant_id: v3, qty: 1 }]);
  });

  it("caps a merged line at 99", async () => {
    await client.query(`insert into carts (user_id) values ($1)`, [USER]);
    await client.query(`insert into cart_items (cart_id, variant_id, qty) select id, $2, 60 from carts where user_id = $1`, [USER, v1]);
    await guestCart([[v1, 98]]);
    await db.execute(mergeGuestCartQuery(USER, GUEST));
    expect(await cartOf(USER)).toEqual([{ variant_id: v1, qty: 99 }]);
  });

  it("runs at most once: a repeated merge (stale cookie, racing request) adds nothing", async () => {
    await guestCart([[v1, 2]]);
    await db.execute(mergeGuestCartQuery(USER, GUEST));
    await db.execute(mergeGuestCartQuery(USER, GUEST));
    expect(await cartOf(USER)).toEqual([{ variant_id: v1, qty: 2 }]);
  });

  it("never merges a cart that belongs to another user (a forged cookie)", async () => {
    await guestCart([[v1, 4]], OTHER);
    await db.execute(mergeGuestCartQuery(USER, GUEST));
    expect(await cartOf(USER)).toEqual([]);
    expect(await cartOf(OTHER)).toEqual([{ variant_id: v1, qty: 4 }]);
  });
});
