import { expect, type Page } from "@playwright/test";
import { Pool } from "@neondatabase/serverless";

// Locally from .env; in CI the variables come from the workflow and there is no .env file.
try {
  process.loadEnvFile(".env");
} catch {}

/** Direct DB access for test fixtures (unpooled URL, same as migrations). */
export function testDb() {
  return new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
}

/** Fixed test accounts on the dev Neon Auth branch (@example.com: never emailed by the app). */
export const USERS = {
  a: { name: "E2E Хэрэглэгч А", email: "e2e-user-a@example.com", password: "e2e-Password-A-123" },
  b: { name: "E2E Хэрэглэгч Б", email: "e2e-user-b@example.com", password: "e2e-Password-B-123" },
  /** Gets role=admin from admin.spec.ts (set in the DB, then a fresh sign-in). */
  admin: { name: "E2E Админ", email: "e2e-admin@example.com", password: "e2e-Password-Admin-123" },
} as const;
export type TestUser = { name: string; email: string; password: string };

/** Signs in through the real UI; registers the account first if it doesn't exist yet. */
export async function signIn(page: Page, user: TestUser, next = "/account") {
  await page.goto(`/auth/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Имэйл").fill(user.email);
  await page.getByLabel("Нууц үг").fill(user.password);
  await page.getByRole("button", { name: "Нэвтрэх", exact: true }).click();

  const outcome = await Promise.race([
    page.waitForURL((u) => !u.pathname.startsWith("/auth/"), { timeout: 20_000 }).then(() => "in" as const),
    // Scoped to the form: Next.js's route announcer is also role="alert".
    page.locator("form").getByRole("alert").waitFor({ timeout: 20_000 }).then(() => "alert" as const),
  ]);
  if (outcome === "in") return;

  // Unknown account: create it through the sign-up form.
  await page.goto(`/auth/sign-up?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Овог нэр").fill(user.name);
  await page.getByLabel("Имэйл").fill(user.email);
  await page.getByLabel("Нууц үг").fill(user.password);
  await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
  await expect(page).not.toHaveURL(/\/auth\//, { timeout: 20_000 });
}

export async function userId(email: string) {
  const pool = testDb();
  try {
    const r = await pool.query<{ id: string }>(`select id from neon_auth."user" where lower(email) = lower($1)`, [email]);
    if (!r.rows[0]) throw new Error(`no neon_auth user ${email}`);
    return r.rows[0].id;
  } finally {
    await pool.end();
  }
}
