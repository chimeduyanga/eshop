// Phase 2 acceptance: an unauthorized user cannot reach admin pages or another user's order.
// Note: with Cache Components the static shell is sent before request-time checks run, so a denied page
// keeps HTTP 200 and renders the not-found UI with <meta name="robots" content="noindex"> (Next docs:
// file-conventions/loading.md#status-codes). We therefore assert on what the response *contains*.
import { expect, test, type Page } from "@playwright/test";
import { signIn, testDb, userId, USERS } from "./helpers";

async function expectNotFound(page: Page) {
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
}

let orderOfB: number;

test.beforeAll(async ({ browser }) => {
  // Make sure both accounts exist (first run registers them), then give user B one order.
  for (const u of [USERS.a, USERS.b]) {
    const ctx = await browser.newContext();
    await signIn(await ctx.newPage(), u);
    await ctx.close();
  }
  const pool = testDb();
  try {
    const b = await userId(USERS.b.email);
    await pool.query(`update neon_auth."user" set role = 'user' where lower(email) in ($1, $2)`, [USERS.a.email, USERS.b.email]);
    const r = await pool.query<{ id: number }>(
      `insert into orders (user_id, email, status, subtotal_mnt, total_mnt, payment_method)
       values ($1, $2, 'delivered', 147000, 154000, 'E2E') returning id`,
      [b, USERS.b.email],
    );
    orderOfB = r.rows[0].id;
    await pool.query(
      `insert into order_items (order_id, name, sku, image_url, unit_price_mnt, qty) values ($1, 'Speckled Mug, Set of 2', 'E2E-SKU', '/x.svg', 147000, 1)`,
      [orderOfB],
    );
  } finally {
    await pool.end();
  }
});

test.afterAll(async () => {
  const pool = testDb();
  try {
    if (orderOfB) await pool.query(`delete from orders where id = $1`, [orderOfB]);
    await pool.query(`update neon_auth."user" set role = 'user' where lower(email) in ($1, $2)`, [USERS.a.email, USERS.b.email]);
  } finally {
    await pool.end();
  }
});

test.describe("signed out", () => {
  for (const path of ["/account", "/account/orders/1001", "/admin", "/checkout", "/wishlist"]) {
    test(`${path} redirects to sign-in`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/auth\/sign-in/);
    });
  }
});

test("a user cannot open another user's order (404), but the owner can", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await signIn(a, USERS.a);
  await a.goto(`/account/orders/${orderOfB}`);
  await expect(a.getByRole("heading", { name: "Захиалга олдсонгүй" })).toBeVisible();
  await expectNotFound(a);
  // Nothing of B's order reaches A's browser, not even in the HTML payload.
  const html = await a.content();
  expect(html).not.toContain(`ORD-${orderOfB}`);
  expect(html).not.toContain("E2E-SKU");

  const b = await (await browser.newContext()).newPage();
  await signIn(b, USERS.b);
  await b.goto(`/account/orders/${orderOfB}`);
  await expect(b.getByRole("heading", { name: `ORD-${orderOfB}` })).toBeVisible();
});

test("a malformed order id is a 404, not an error", async ({ page }) => {
  await signIn(page, USERS.a);
  for (const id of ["abc", "-1", "99999999999", "1001%27%20or%201=1"]) {
    const res = await page.goto(`/account/orders/${id}`);
    expect(res?.status(), id).toBeLessThan(500);
    await expect(page.getByRole("heading", { name: "Захиалга олдсонгүй" }), id).toBeVisible();
  }
});

test("a non-admin gets 404 on /admin; an admin gets the dashboard", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, USERS.a);
  await page.goto("/admin");
  await expectNotFound(page);
  await expect(page.getByRole("heading", { name: "Хяналтын самбар" })).toHaveCount(0);
  expect(await page.content()).not.toContain("Хяналтын самбар");
  await expect(page.getByRole("navigation", { name: "Админ цэс" })).toHaveCount(0);

  const pool = testDb();
  try {
    await pool.query(`update neon_auth."user" set role = 'admin' where lower(email) = lower($1)`, [USERS.a.email]);
  } finally {
    await pool.end();
  }
  // A fresh session picks up the new role (the cookie caches user data for up to 5 minutes).
  const fresh = await (await browser.newContext()).newPage();
  await signIn(fresh, USERS.a, "/admin");
  await expect(fresh.getByRole("heading", { name: /Сайн байна уу/ })).toBeVisible();
});

test("?next= pointing off-site falls back to /account", async ({ page }) => {
  await signIn(page, USERS.a, "//evil.example/steal");
  await expect(page).toHaveURL((u) => u.pathname === "/account" && u.host.startsWith("localhost:"));
});
