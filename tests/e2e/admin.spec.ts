// Phase 6: admin area — access, fulfilment through the state machine, manual refund, inventory, CSV, product editor.
// Orders are DB fixtures (email e2e-admin-fixture@example.com) so the test doesn't depend on the checkout flow.
import { expect, test, type Page } from "@playwright/test";
import { signIn, testDb, USERS } from "./helpers";

const FIXTURE_EMAIL = "e2e-admin-fixture@example.com";
const SKU = "SMS"; // seeded Speckled Mug Set

async function q<T>(text: string, params: unknown[] = []) {
  const pool = testDb();
  try {
    return (await pool.query(text, params)).rows as T[];
  } finally {
    await pool.end();
  }
}

/** A paid (or other status) order for one mug, as checkout would have left it. */
async function fixtureOrder(status: string) {
  const [v] = await q<{ id: number; product_id: number; price_mnt: number }>(`select id, product_id, price_mnt from product_variants where sku = $1`, [SKU]);
  const total = v.price_mnt * 2 + 7000;
  const [o] = await q<{ id: number }>(
    `insert into orders (email, phone, status, subtotal_mnt, shipping_mnt, tax_mnt, total_mnt, shipping_address)
     values ($1, '99112233', $2, $3, 7000, $4, $5, $6) returning id`,
    [FIXTURE_EMAIL, status, v.price_mnt * 2, Math.round(total / 11), total, JSON.stringify({ name: "Тест Хэрэглэгч", phone: "99112233", city: "Улаанбаатар", district: "Хан-Уул", khoroo: "15-р хороо", line1: "21-р байр" })],
  );
  await q(`insert into order_items (order_id, product_id, variant_id, name, sku, image_url, unit_price_mnt, qty) values ($1, $2, $3, 'Speckled Mug Set', $4, '/x.svg', $5, 2)`, [o.id, v.product_id, v.id, SKU, v.price_mnt]);
  await q(`insert into order_events (order_id, status, actor) values ($1, $2, 'Test')`, [o.id, status]);
  return { id: o.id, total };
}

let stockBefore: number;

async function cleanup() {
  await q(`delete from email_messages where order_id in (select id from orders where email = $1)`, [FIXTURE_EMAIL]);
  await q(`delete from refunds where order_id in (select id from orders where email = $1)`, [FIXTURE_EMAIL]);
  await q(`delete from ebarimt_receipts where order_id in (select id from orders where email = $1)`, [FIXTURE_EMAIL]);
  await q(`delete from orders where email = $1`, [FIXTURE_EMAIL]);
  await q(`delete from products where slug like 'e2e-admin-%'`);
}

async function signInAdmin(page: Page, next = "/admin") {
  // The account must exist before its role can be set; the session cookie caches the role, so sign in afresh.
  const [u] = await q<{ role: string | null }>(`select role from neon_auth."user" where lower(email) = $1`, [USERS.admin.email]);
  if (u?.role !== "admin") {
    await signIn(page, USERS.admin, "/account");
    await q(`update neon_auth."user" set role = 'admin' where lower(email) = $1`, [USERS.admin.email]);
    await page.context().clearCookies();
  }
  await signIn(page, USERS.admin, next);
}

test.beforeAll(async () => {
  await cleanup();
  stockBefore = (await q<{ stock: number }>(`select stock from product_variants where sku = $1`, [SKU]))[0].stock;
});
test.afterAll(async () => {
  await cleanup();
  // Don't leave a known-password admin account behind.
  await q(`update neon_auth."user" set role = 'user' where lower(email) = $1`, [USERS.admin.email]);
  await q(`update product_variants set stock = $1 where sku = $2`, [stockBefore, SKU]);
});

test("a signed-in customer gets a 404 for /admin and the admin APIs", async ({ page }) => {
  await signIn(page, USERS.a, "/account");
  for (const path of ["/admin", "/admin/orders", "/admin/products/new", "/admin/inventory"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBeLessThan(500);
    // Streaming may already have sent 200; the not-found page is marked noindex and shows no admin chrome.
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first(), path).toBeAttached();
    await expect(page.getByRole("navigation", { name: "Админ цэс" }), path).toHaveCount(0);
    await expect(page.getByRole("heading", { name: /Сайн байна уу|Захиалга|Шинэ бараа|Нөөц/ }), path).toHaveCount(0);
  }
  expect((await page.request.get("/api/admin/export?from=2026-01-01&to=2026-01-31")).status()).toBe(404);
  expect((await page.request.get("/api/imagekit/auth")).status()).toBe(404);
});

test("dashboard renders for the admin", async ({ page }) => {
  await signInAdmin(page);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: /Сайн байна уу/ })).toBeVisible();
  await expect(page.getByText("Орлого (30 хоног)")).toBeVisible();
  await expect(page.getByText("Шилдэг бараа")).toBeVisible();
  await expect(page.getByText("Нөөц багассан").first()).toBeVisible();
  await expect(page.getByText("Төлбөрийн асуудал")).toBeVisible();
});

test("fulfilment offers only allowed steps; shipping needs carrier + tracking", async ({ page }) => {
  const pending = await fixtureOrder("pending");
  const paid = await fixtureOrder("paid");
  await signInAdmin(page, `/admin/orders/${pending.id}`);
  // Unpaid: no fulfilment step except cancelling.
  await expect(page.getByRole("button", { name: /Хүргэлтэд гарсан|Бэлтгэж байна/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Цуцлах" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Буцаалт бүртгэх" })).toBeDisabled();

  await page.goto(`/admin/orders/${paid.id}`);
  await page.getByRole("button", { name: "→ Бэлтгэж байна" }).click();
  await expect(page.getByRole("button", { name: "→ Хүргэлтэд гарсан" })).toBeDisabled();
  await page.getByLabel("Хүргэгч").fill("Монгол шуудан");
  await page.getByLabel("Tracking дугаар").fill("MN-E2E-1");
  await page.getByRole("button", { name: "→ Хүргэлтэд гарсан" }).click();
  await expect(page.getByRole("button", { name: "→ Хүргэгдсэн" })).toBeVisible();
  const [o] = await q<{ status: string; tracking_number: string }>(`select status, tracking_number from orders where id = $1`, [paid.id]);
  expect(o).toEqual({ status: "shipped", tracking_number: "MN-E2E-1" });

  // Phase 9: the "shipped" email is recorded once, and never sent to an @example.com address.
  await expect
    .poll(async () => (await q<{ status: string; error: string }>(`select status, error from email_messages where key = $1`, [`order-shipped-${paid.id}`]))[0] ?? null)
    .toEqual({ status: "skipped", error: "test address" });
  await page.reload();
  const emailCard = page.locator("[data-slot=card]").filter({ has: page.locator("[data-slot=card-title]", { hasText: /^Имэйл$/ }) });
  await expect(emailCard.getByText("Хүргэлтэд гарсан")).toBeVisible();
  await expect(emailCard.getByText("Илгээгээгүй")).toBeVisible();
  // Re-sending the confirmation is offered for a paid-like order and also stays unsent for a test address.
  await emailCard.getByRole("button", { name: "Дахин илгээх" }).click();
  await expect(page.getByText("Баталгаажуулах имэйлийг дахин илгээлээ")).toBeVisible();
  await expect
    .poll(async () => (await q<{ n: number }>(`select count(*)::int as n from email_messages where order_id = $1 and kind = 'confirmation' and status = 'skipped'`, [paid.id]))[0].n)
    .toBe(1);
});

test("refund dialog: warning, partial refund with restock, duplicate bank reference refused", async ({ page }) => {
  const order = await fixtureOrder("delivered");
  const stock = async () => (await q<{ stock: number }>(`select stock from product_variants where sku = $1`, [SKU]))[0].stock;
  const before = await stock();
  await signInAdmin(page, `/admin/orders/${order.id}`);

  const open = async () => {
    await page.getByRole("button", { name: "Буцаалт бүртгэх" }).click();
    return page.getByRole("dialog");
  };
  let dialog = await open();
  await expect(dialog.getByText("Энэ товч мөнгө шилжүүлэхгүй.")).toBeVisible();
  await dialog.getByLabel("Дүн (₮)").fill(String(order.total + 1));
  await expect(dialog.getByText(/хооронд бүхэл тоо/)).toBeVisible();
  await dialog.getByLabel("Дүн (₮)").fill("10000");
  await dialog.getByLabel("Банкны гүйлгээний дугаар").fill(`E2E-TX-${order.id}`);
  await dialog.getByLabel("Шалтгаан").fill("Нэг аяга хагарсан");
  await dialog.getByLabel(/буцааж оруулах тоо/).fill("1");
  await dialog.getByRole("button", { name: "10,000₮ бүртгэх" }).click();
  await expect(page.getByText("10,000₮ буцаалт бүртгэгдлээ")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const [o] = await q<{ status: string; refunded_mnt: number }>(`select status, refunded_mnt from orders where id = $1`, [order.id]);
  expect(o).toEqual({ status: "partially_refunded", refunded_mnt: 10000 });
  expect(await stock()).toBe(before + 1);

  dialog = await open();
  await dialog.getByLabel("Дүн (₮)").fill("5000");
  await dialog.getByLabel("Банкны гүйлгээний дугаар").fill(`E2E-TX-${order.id}`);
  await dialog.getByLabel("Шалтгаан").fill("Дахин");
  await dialog.getByRole("button", { name: "5,000₮ бүртгэх" }).click();
  await expect(page.getByText("Энэ банкны гүйлгээний дугаар өмнө нь бүртгэгдсэн байна.")).toBeVisible();
  expect((await q(`select 1 from refunds where order_id = $1`, [order.id])).length).toBe(1);
});

test("inventory: inline edit saves on blur; low-stock filter", async ({ page }) => {
  await signInAdmin(page, "/admin/inventory");
  await page.getByLabel("Нөөц хайх").fill(SKU);
  const input = page.getByLabel(`${SKU} нөөц`, { exact: true });
  await input.fill("3");
  await input.blur();
  await expect(page.getByText(`${SKU}: нөөц 3`)).toBeVisible();
  expect((await q<{ stock: number }>(`select stock from product_variants where sku = $1`, [SKU]))[0].stock).toBe(3);
  await page.getByLabel("Нөөц хайх").fill("");
  await page.getByText("Зөвхөн бага үлдсэн").click();
  await expect(page.getByLabel(`${SKU} нөөц`, { exact: true })).toBeVisible(); // 3 ≤ threshold
});

test("CSV export and ImageKit auth work for the admin", async ({ page }) => {
  await fixtureOrder("paid");
  await signInAdmin(page, "/admin/orders");
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const res = await page.request.get(`/api/admin/export?from=${day(new Date(Date.now() - 30 * 864e5))}&to=${day(new Date(Date.now() + 864e5))}`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const text = await res.text();
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text).toContain("QPay шимтгэл (тооцоолсон)");
  expect(text).toContain(FIXTURE_EMAIL);
  expect((await page.request.get(`/api/admin/export?from=2026-02-01&to=2026-01-01`)).status()).toBe(400);
  expect((await page.request.get(`/api/admin/export?from=2020-01-01&to=2030-12-31`)).status()).toBe(400); // over a year
  const auth = await page.request.get("/api/imagekit/auth");
  expect(auth.status()).toBe(200);
  expect(Object.keys(await auth.json()).sort()).toEqual(["expire", "publicKey", "signature", "token"]);
});

test("product editor: shows duplicate-variant errors, then creates the product", async ({ page }) => {
  await signInAdmin(page, "/admin/products/new");
  await page.getByLabel("Нэр", { exact: true }).fill("E2E Админ бараа");
  await page.getByLabel("Slug (URL)").fill("e2e-admin-baraa");
  await page.getByLabel("1-р хувилбарын өнгө").fill("Цагаан");
  await page.getByLabel("1-р хувилбарын SKU").fill("E2E-ADM-1");
  await page.getByLabel("1-р хувилбарын үнэ").fill("45000");
  await page.getByRole("button", { name: "Хувилбар нэмэх" }).click();
  await page.getByLabel("2-р хувилбарын өнгө").fill("цагаан");
  await page.getByLabel("2-р хувилбарын SKU").fill("E2E-ADM-2");
  await page.getByRole("button", { name: "Бараа үүсгэх" }).click();
  await expect(page.getByText("1-р хувилбартай ижил өнгө, размертай байна").first()).toBeVisible();

  await page.getByLabel("2-р хувилбарын өнгө").fill("Хар");
  await page.getByRole("button", { name: "AI-аар ноорог" }).click();
  await expect(page.getByLabel("Тайлбар", { exact: true })).not.toHaveValue("");
  await expect(page.getByLabel("SEO гарчиг")).toHaveValue(/E2E Админ бараа/);
  await page.getByRole("button", { name: "Бараа үүсгэх" }).click();
  await expect(page).toHaveURL(/\/admin\/products\/\d+$/, { timeout: 15_000 });
  const rows = await q<{ sku: string; status: string }>(`select v.sku, p.status from products p join product_variants v on v.product_id = p.id where p.slug = 'e2e-admin-baraa' order by v.position`);
  expect(rows).toEqual([
    { sku: "E2E-ADM-1", status: "draft" },
    { sku: "E2E-ADM-2", status: "draft" },
  ]);
});
