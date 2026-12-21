import { expect, test, type BrowserContext } from "@playwright/test";
import { signIn, testDb, USERS } from "./helpers";

// Regression: when Neon Auth had to change the session cookies (expired/revoked session, refreshed token, spoiled
// cache), a page render crashed with "Cookies can only be modified in a Server Action or Route Handler" because the
// SDK wrote cookies during render. proxy.ts now does that before every page and hands the result to the render.
const SESSION_DATA = "__Secure-neon-auth.local.session_data";
const SESSION_TOKEN = "__Secure-neon-auth.session_token";

/** Replace a cookie's value, keeping its domain/path/flags (a Secure cookie on http://localhost needs them). */
async function spoil(context: BrowserContext, name: string, value: string) {
  const cookie = (await context.cookies()).find((c) => c.name === name);
  expect(cookie, name).toBeTruthy();
  await context.addCookies([{ ...cookie!, value }]);
}

const PAGES = ["/", "/products", "/products/speckled-mug-set"];
const crashed = (page: import("@playwright/test").Page) => page.getByRole("heading", { name: /алдаа гарлаа/i });

test("a session old enough to be renewed: pages render signed in (the renewal happens in the proxy)", async ({ page, context }) => {
  await signIn(page, USERS.a, "/");
  // Age this session by two days (7-day sessions; Neon Auth renews after one day) and drop the 5-minute cache, so the
  // next lookup goes upstream and comes back with renewed cookies, the case that used to crash public pages.
  const token = decodeURIComponent((await context.cookies()).find((c) => c.name === SESSION_TOKEN)!.value).split(".")[0];
  const db = testDb();
  const { rowCount } = await db.query(
    `update neon_auth.session set "createdAt" = now() - interval '2 days', "updatedAt" = now() - interval '2 days', "expiresAt" = now() + interval '5 days' where token = $1`,
    [token],
  );
  expect(rowCount).toBe(1);
  await context.clearCookies({ name: SESSION_DATA });

  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("banner").getByRole("link", { name: /^Миний бүртгэл \(/ }), path).toBeVisible();
    await expect(crashed(page), path).toHaveCount(0);
  }
  // Renewed upstream: a fresh 7-day expiry.
  const { rows } = await db.query(`select "expiresAt" > now() + interval '6 days' as renewed from neon_auth.session where token = $1`, [token]);
  await db.end();
  expect(rows[0]?.renewed).toBe(true);
});

test("an expired/revoked session on public pages: no crash, the visitor is shown as signed out", async ({ page, context }) => {
  await signIn(page, USERS.a, "/");
  await context.clearCookies({ name: SESSION_DATA });
  await spoil(context, SESSION_TOKEN, "revoked-session-token");

  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("banner").getByRole("link", { name: "Нэвтрэх" }), path).toBeVisible();
    await expect(crashed(page), path).toHaveCount(0);
  }
  // Private pages still send the visitor to sign in.
  await page.goto("/account");
  await expect(page).toHaveURL(/\/auth\/sign-in/);
});

test("a spoiled session cache with a valid session: pages render signed in and the cache is rebuilt", async ({ page, context }) => {
  await signIn(page, USERS.a, "/");
  await spoil(context, SESSION_DATA, "not-a-valid-jwt");

  for (const path of [...PAGES, "/account"]) {
    await page.goto(path);
    await expect(page.getByRole("banner").getByRole("link", { name: /^Миний бүртгэл \(/ }), path).toBeVisible();
    await expect(crashed(page), path).toHaveCount(0);
  }
  expect((await context.cookies()).find((c) => c.name === SESSION_DATA)?.value).not.toBe("not-a-valid-jwt");
});
