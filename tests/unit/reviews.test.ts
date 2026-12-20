// Phase 7 mandatory tests (Implementation Plan phase 7.4): reviews only for delivered purchases; account deletion.
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import type { AppDb } from "@/db/types";
import { authorDisplayName } from "@/lib/review";
import { deleteAccountCore } from "@/server/account";
import { canReview, submitReviewCore } from "@/server/reviews";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const userA = { id: A, name: "Дорж Бат-Эрдэнэ" };
const userB = { id: B, name: "Сараа" };

const client = new PGlite({ extensions: { pg_trgm } });
const db = drizzle({ client, schema: s }) as unknown as AppDb;
const q = async <T>(text: string, params: unknown[] = []) => (await client.query<T>(text, params)).rows;

let cat: number, lamp: number, mug: number, vLamp: number;

beforeAll(async () => {
  await client.exec(`create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, name text not null, email text not null, role text);`);
  await migrate(drizzle({ client, schema: s }), { migrationsFolder: "./drizzle" });
  [{ id: cat }] = await q<{ id: number }>(`insert into categories (slug, name, image_url) values ('c', 'C', '/x.svg') returning id`);
  [{ id: lamp }, { id: mug }] = await q<{ id: number }>(`insert into products (slug, name, category_id, status) values ('lamp', 'Lamp', $1, 'active'), ('mug', 'Mug', $1, 'active') returning id`, [cat]);
  [{ id: vLamp }] = await q<{ id: number }>(`insert into product_variants (product_id, sku, price_mnt, stock) values ($1, 'L1', 50000, 5) returning id`, [lamp]);
}, 30_000);

beforeEach(async () => {
  await client.exec(`delete from reviews; delete from orders; delete from carts; delete from wishlist_items; delete from neon_auth."user";
    insert into neon_auth."user" values ('${A}', 'Дорж Бат-Эрдэнэ', 'a@example.com', null), ('${B}', 'Сараа', 'b@example.com', null);
    update products set rating_avg = 0, rating_count = 0;`);
});

/** An order of `user` containing `product`, with the given event history; the last status is the order's. */
async function order(user: string, product: number, history: s.OrderStatus[]) {
  const status = history.at(-1)!;
  const [{ id }] = await q<{ id: number }>(`insert into orders (user_id, email, status, subtotal_mnt, total_mnt) values ($1, 'x@example.com', $2, 50000, 57000) returning id`, [user, status]);
  await q(`insert into order_items (order_id, product_id, name, sku, image_url, unit_price_mnt, qty) values ($1, $2, 'P', 'L1', '/x.svg', 50000, 1)`, [id, product]);
  for (const st of history) await q(`insert into order_events (order_id, status) values ($1, $2)`, [id, st]);
  return id;
}
const review = (productId: number, rating = 5) => ({ productId, rating, title: "Гоё бараа", body: "Чанар сайтай, хурдан хүргэсэн." });
const ratingOf = async (id: number) => (await q<{ rating_avg: number; rating_count: number }>(`select rating_avg, rating_count from products where id = $1`, [id]))[0];

describe("authorDisplayName", () => {
  it("shows the given name and the surname's initial", () => {
    expect(authorDisplayName("Дорж Бат-Эрдэнэ")).toBe("Бат-Эрдэнэ Д.");
    expect(authorDisplayName("Д.Бат-Эрдэнэ")).toBe("Бат-Эрдэнэ Д.");
    expect(authorDisplayName("  Дорж.  Бат-Эрдэнэ ")).toBe("Бат-Эрдэнэ Д.");
    expect(authorDisplayName("Сараа")).toBe("Сараа");
    expect(authorDisplayName("")).toBe("Худалдан авагч");
    expect(authorDisplayName(null)).toBe("Худалдан авагч");
  });
});

describe("reviews", () => {
  it("refuses a buyer whose order was not delivered", async () => {
    for (const history of [["pending"], ["pending", "paid"], ["pending", "paid", "processing", "shipped"], ["pending", "cancelled"]] as s.OrderStatus[][]) {
      await order(A, lamp, history);
    }
    const r = await submitReviewCore(db, userA, review(lamp));
    expect(r).toEqual({ ok: false, error: expect.stringContaining("хүргэгдсэн") });
    expect(await q(`select 1 from reviews`)).toHaveLength(0);
    expect(await ratingOf(lamp)).toEqual({ rating_avg: 0, rating_count: 0 });
  });

  it("refuses someone who never bought it, and a delivered order of another product", async () => {
    await order(B, lamp, ["pending", "paid", "processing", "shipped", "delivered"]);
    await order(A, mug, ["pending", "paid", "processing", "shipped", "delivered"]);
    expect((await submitReviewCore(db, userA, review(lamp))).ok).toBe(false);
  });

  it("refuses after a full refund, allows after a partial one", async () => {
    await order(A, lamp, ["pending", "paid", "processing", "shipped", "delivered", "refunded"]);
    expect(await canReview(db, A, lamp)).toBe(false);
    await order(B, lamp, ["pending", "paid", "processing", "shipped", "delivered", "partially_refunded"]);
    expect(await canReview(db, B, lamp)).toBe(true);
  });

  it("delivered: posts once, a second post edits it; the rating is recomputed from the reviews", async () => {
    await order(A, lamp, ["pending", "paid", "processing", "shipped", "delivered"]);
    await order(B, lamp, ["pending", "paid", "processing", "shipped", "delivered"]);
    expect(await submitReviewCore(db, userA, review(lamp, 5))).toEqual({ ok: true, edited: false });
    expect(await submitReviewCore(db, userB, review(lamp, 2))).toEqual({ ok: true, edited: false });
    expect(await ratingOf(lamp)).toEqual({ rating_avg: 3.5, rating_count: 2 });
    expect(await submitReviewCore(db, userA, review(lamp, 3))).toEqual({ ok: true, edited: true });
    expect(await ratingOf(lamp)).toEqual({ rating_avg: 2.5, rating_count: 2 });
    const rows = await q<{ author_name: string }>(`select author_name from reviews where user_id = $1`, [A]);
    expect(rows).toEqual([{ author_name: "Бат-Эрдэнэ Д." }]);
  });

  it("validates rating, title and body", async () => {
    await order(A, lamp, ["pending", "paid", "processing", "shipped", "delivered"]);
    expect((await submitReviewCore(db, userA, { ...review(lamp), rating: 0 })).ok).toBe(false);
    expect((await submitReviewCore(db, userA, { ...review(lamp), rating: 6 })).ok).toBe(false);
    expect((await submitReviewCore(db, userA, { ...review(lamp), title: " " })).ok).toBe(false);
    expect((await submitReviewCore(db, userA, { ...review(lamp), body: "богино" })).ok).toBe(false);
  });
});

describe("deleteAccountCore", () => {
  it("removes the user, their cart, wishlist and reviews; keeps orders unlinked; recomputes ratings", async () => {
    const o = await order(A, lamp, ["pending", "paid", "processing", "shipped", "delivered"]);
    await order(B, lamp, ["pending", "paid", "processing", "shipped", "delivered"]);
    await submitReviewCore(db, userA, review(lamp, 5));
    await submitReviewCore(db, userB, review(lamp, 3));
    const [{ id: cart }] = await q<{ id: string }>(`insert into carts (user_id) values ($1) returning id`, [A]);
    await q(`insert into cart_items (cart_id, variant_id, qty) values ($1, $2, 1)`, [cart, vLamp]);
    await q(`insert into wishlist_items (user_id, product_id) values ($1, $2)`, [A, mug]);

    expect(await deleteAccountCore(db, A)).toBe(true);
    expect(await q(`select 1 from neon_auth."user" where id = $1`, [A])).toHaveLength(0);
    expect(await q(`select 1 from carts where user_id = $1`, [A])).toHaveLength(0);
    expect(await q(`select 1 from wishlist_items where user_id = $1`, [A])).toHaveLength(0);
    expect(await q(`select 1 from reviews where user_id = $1`, [A])).toHaveLength(0);
    expect(await q(`select user_id from orders where id = $1`, [o])).toEqual([{ user_id: null }]);
    expect(await ratingOf(lamp)).toEqual({ rating_avg: 3, rating_count: 1 });
    // B is untouched; deleting again is a no-op
    expect(await q(`select 1 from neon_auth."user" where id = $1`, [B])).toHaveLength(1);
    expect(await deleteAccountCore(db, A)).toBe(false);
  });
});
