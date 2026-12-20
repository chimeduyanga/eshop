// Phase 7: account pages, reviews only for delivered purchases, profile name, account deletion.
import { expect, test } from "@playwright/test";
import { signIn, testDb, userId, USERS, type TestUser } from "./helpers";

const SKU = "SMS"; // seeded Speckled Mug Set

async function q<T>(text: string, params: unknown[] = []) {
  const pool = testDb();
  try {
    return (await pool.query(text, params)).rows as T[];
  } finally {
    await pool.end();
  }
}

async function mug() {
  const [m] = await q<{ product_id: number; slug: string; name: string }>(
    `select v.product_id, p.slug, p.name from product_variants v join products p on p.id = v.product_id where v.sku = $1`,
    [SKU],
  );
  return m;
}

/** An order of user B for the mug, with the given status history. */
async function orderForB(history: string[]) {
  const m = await mug();
  const b = await userId(USERS.b.email);
  const [o] = await q<{ id: number }>(
    `insert into orders (user_id, email, status, subtotal_mnt, shipping_mnt, total_mnt, shipping_address)
     values ($1, $2, $3, 147000, 7000, 154000, $4) returning id`,
    [b, USERS.b.email, history.at(-1), JSON.stringify({ name: "Сараа Б.", phone: "99112233", city: "Улаанбаатар", district: "Хан-Уул", khoroo: "15-р хороо", line1: "21-р байр" })],
  );
  await q(`insert into order_items (order_id, product_id, name, sku, image_url, unit_price_mnt, qty) values ($1, $2, $3, $4, '/x.svg', 147000, 1)`, [o.id, m.product_id, m.name, SKU]);
  for (const st of history) await q(`insert into order_events (order_id, status, actor) values ($1, $2, 'E2E')`, [o.id, st]);
  return o.id;
}

async function cleanupB() {
  const b = await userId(USERS.b.email).catch(() => null);
  if (!b) return;
  const m = await mug();
  await q(`delete from reviews where user_id = $1`, [b]);
  await q(
    `update products set rating_avg = coalesce((select round(avg(rating)::numeric, 1)::real from reviews where product_id = $1), 0),
       rating_count = (select count(*)::int from reviews where product_id = $1) where id = $1`,
    [m.product_id],
  );
  await q(`delete from orders where user_id = $1 and email = $2 and id in (select order_id from order_events where actor = 'E2E')`, [b, USERS.b.email]);
}

test.beforeAll(cleanupB);
test.afterAll(cleanupB);

test("overview: nav, profile, address and recent orders; the name can be changed", async ({ page }) => {
  await orderForB(["pending", "paid"]);
  await signIn(page, USERS.b, "/account");
  await expect(page.getByRole("navigation", { name: "Бүртгэлийн цэс" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Профайл" })).toBeVisible();
  await expect(page.getByText("Сараа Б. · 99112233")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Сүүлийн захиалгууд" })).toBeVisible();
  await expect(page.getByText("Хадгалсан яриа алга.")).toBeVisible();

  const name = page.getByLabel("Овог нэр");
  await name.fill("E2E Хэрэглэгч Шинэ");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByText("Нэр хадгалагдлаа")).toBeVisible();
  expect((await q<{ name: string }>(`select name from neon_auth."user" where lower(email) = $1`, [USERS.b.email]))[0].name).toBe("E2E Хэрэглэгч Шинэ");
  await name.fill(USERS.b.name);
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByText("Нэр хадгалагдлаа").first()).toBeVisible();
});

test("no review for an order that is not delivered yet", async ({ page }) => {
  const id = await orderForB(["pending", "paid", "processing", "shipped"]);
  await signIn(page, USERS.b, `/account/orders/${id}`);
  await expect(page.getByRole("heading", { name: `ORD-${id}` })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Явц" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Сэтгэгдэл бичих" })).toHaveCount(0);
  // Orders list: the card counts the order's items (guards the correlated-subquery bug).
  await page.goto("/account/orders");
  await expect(page.getByRole("link", { name: new RegExp(`ORD-${id}\\b`) })).toContainText("· 1 ширхэг");
  const m = await mug();
  await page.goto(`/products/${m.slug}`);
  await expect(page.getByText("Зөвхөн хүргэгдсэн захиалгатай худалдан авагч сэтгэгдэл бичих боломжтой.")).toBeVisible();
});

test("delivered: write a review from the order, it shows on the product page; posting again edits it", async ({ page }) => {
  const id = await orderForB(["pending", "paid", "processing", "shipped", "delivered"]);
  const m = await mug();
  await signIn(page, USERS.b, `/account/orders/${id}`);
  await page.getByRole("button", { name: "Сэтгэгдэл бичих" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Нийтлэх" }).click();
  await expect(dialog.getByText("Од сонгоно уу")).toBeVisible();
  await dialog.getByRole("radio", { name: "4 од" }).click();
  await dialog.getByLabel("Гарчиг").fill("E2E: гоё аяга");
  await dialog.getByLabel("Сэтгэгдэл", { exact: true }).fill("Өнгө нь зурагтайгаа адилхан, хүргэлт хурдан байлаа.");
  await dialog.getByRole("button", { name: "Нийтлэх" }).click();
  await expect(page.getByText("Сэтгэгдэл нийтлэгдлээ")).toBeVisible();

  await page.goto(`/products/${m.slug}#reviews`);
  await expect(page.getByRole("heading", { name: "E2E: гоё аяга" })).toBeVisible();
  await page.getByRole("button", { name: "Сэтгэгдэл засах" }).click();
  await page.getByRole("dialog").getByLabel("Гарчиг").fill("E2E: маш гоё аяга");
  await page.getByRole("dialog").getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByText("Сэтгэгдэл шинэчлэгдлээ")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "E2E: маш гоё аяга" })).toBeVisible();
  expect(await q(`select 1 from reviews where user_id = $1`, [await userId(USERS.b.email)])).toHaveLength(1);
});

test("delete account: confirmation word, signed out, user row gone", async ({ page }) => {
  const doomed: TestUser = { name: "E2E Устгах Хэрэглэгч", email: `e2e-delete-${Date.now()}@example.com`, password: "e2e-Password-Del-123" };
  await signIn(page, doomed, "/account");
  await page.getByRole("button", { name: "Бүртгэл устгах" }).click();
  const confirm = page.getByRole("alertdialog").getByRole("button", { name: "Бүрмөсөн устгах" });
  await expect(confirm).toBeDisabled();
  await page.getByLabel(/«УСТГАХ» гэж бичнэ үү/).fill("устгах");
  await confirm.click();
  await expect(page).toHaveURL(/\/\?account=deleted$/, { timeout: 20_000 });
  expect(await q(`select 1 from neon_auth."user" where lower(email) = $1`, [doomed.email])).toHaveLength(0);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/auth\/sign-in/);
});
