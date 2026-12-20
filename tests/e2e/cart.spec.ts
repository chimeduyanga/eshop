// Phase 4: cart, wishlist, compare. Acceptance: a guest's cart is merged into the user's cart on sign-in.
import { expect, test, type Page } from "@playwright/test";
import { signIn, testDb, userId, USERS } from "./helpers";

const drawer = (page: Page) => page.getByRole("dialog", { name: "Таны сагс" });
const lines = (scope: ReturnType<Page["getByRole"]> | Page) => scope.getByTestId("cart-line");

/** Runs a UI step and waits for the server action it triggers to answer. */
async function act(page: Page, step: () => Promise<unknown>) {
  const answered = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"]);
  await step();
  await answered;
}

async function addFromProductPage(page: Page, slug: string, opts: { color?: string; size?: string } = {}) {
  await page.goto(`/products/${slug}`);
  if (opts.color) await page.getByRole("button", { name: opts.color, exact: true }).click();
  if (opts.size) await page.getByRole("button", { name: opts.size, exact: true }).click();
  // Wait for the server action's answer (the open drawer makes the page behind it inert, so its button can't be polled).
  await act(page, () => page.getByRole("button", { name: "Сагсанд нэмэх" }).click());
  await expect(drawer(page)).toBeVisible();
}

test("guest cart: add, change quantity, survives reload, remove → empty state", async ({ page }) => {
  await addFromProductPage(page, "speckled-mug-set");
  const d = drawer(page);
  await expect(lines(d)).toHaveCount(1);
  await expect(lines(d).first()).toContainText("Speckled Mug, Set of 2");
  await expect(d.getByTestId("cart-subtotal")).toHaveText("147,000₮");
  await expect(d.getByText("Үнэгүй хүргэлт хүртэл 153,000₮ дутуу байна")).toBeVisible();

  await act(page, () => d.getByRole("button", { name: "Speckled Mug, Set of 2: тоо нэмэх" }).click());
  await expect(d.getByTestId("cart-subtotal")).toHaveText("294,000₮");
  await act(page, () => d.getByRole("button", { name: "Speckled Mug, Set of 2: тоо нэмэх" }).click());
  await expect(d.getByText("Танд үнэгүй хүргэлт хамаарна!")).toBeVisible();

  // The cart lives in the DB behind an httpOnly cookie, so it survives a reload.
  const cookie = (await page.context().cookies()).find((c) => c.name === "cart_id");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  await page.goto("/cart");
  await expect(lines(page)).toHaveCount(1);
  await expect(page.getByTestId("cart-subtotal")).toHaveText("441,000₮");
  await expect(page.getByRole("banner").getByRole("button", { name: "Сагс, 3 бараа" })).toBeVisible();

  await act(page, () => page.getByRole("button", { name: "Speckled Mug, Set of 2: сагснаас хасах" }).click());
  await expect(page.getByText("Таны сагс хоосон байна")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Таны сагс хоосон байна")).toBeVisible();
});

test("variants: the chosen color and size become the cart line", async ({ page }) => {
  await addFromProductPage(page, "merino-crew-sweater", { color: "Charcoal", size: "M" });
  await expect(lines(drawer(page)).first()).toContainText("Charcoal · M");
});

test("complete the look: one-tap add for single-variant suggestions", async ({ page }) => {
  await addFromProductPage(page, "dune-stoneware-vase");
  const d = drawer(page);
  const look = d.getByRole("region", { name: "Иж бүрдлийг гүйцээх" });
  await expect(look.getByRole("listitem")).toHaveCount(3);
  await act(page, () => look.getByRole("button", { name: "Нэмэх", exact: true }).first().click());
  await expect(lines(d)).toHaveCount(2);
});

test("compare: pick two products, open the table, get the (mock) AI summary", async ({ page }) => {
  await page.goto("/categories/lighting");
  await page.getByRole("button", { name: "Pleated Linen Table Lamp: харьцуулах" }).click();
  const tray = page.getByRole("region", { name: "Харьцуулах бараа" });
  await expect(tray.getByText("Дахиад нэг бараа сонгоно уу")).toBeVisible();
  await page.getByRole("button", { name: "Travertine Dome Lamp: харьцуулах" }).click();
  await tray.getByRole("link", { name: /Харьцуулах \(2\)/ }).click();

  await expect(page).toHaveURL(/\/compare\?p=/);
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader", { name: /Pleated Linen Table Lamp/ })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: /Travertine Dome Lamp/ })).toBeVisible();
  await expect(table.getByRole("rowheader", { name: "Материал" })).toBeVisible();

  await page.getByRole("button", { name: "Дүгнэлт гаргах" }).click();
  await expect(page.getByText(/Хамгийн хямд нь Pleated Linen Table Lamp/)).toBeVisible();

  // The list is kept across pages (localStorage) and the tray can clear it.
  await page.goto("/products");
  await expect(tray.getByRole("button", { name: "Pleated Linen Table Lamp: хасах" })).toBeVisible();
  await tray.getByRole("button", { name: "Цэвэрлэх" }).click();
  await expect(tray).toHaveCount(0);
});

test("wishlist needs an account: a signed-out heart goes to sign-in", async ({ page }) => {
  await page.goto("/products/waffle-wool-throw");
  // A click that lands before hydration does nothing (normal for SSR), so retry until the redirect happens.
  await expect(async () => {
    await page.getByRole("button", { name: "Waffle Wool Throw: хадгалах" }).click({ timeout: 1000 });
    await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fproducts%2Fwaffle-wool-throw/, { timeout: 1500 });
  }).toPass({ timeout: 15_000 });
});

// Needs Neon Auth (trusted origin http://localhost:3000).
test.describe("signed in", () => {
  test.beforeEach(async () => {
    const pool = testDb();
    try {
      const id = await userId(USERS.a.email).catch(() => null);
      if (id) {
        await pool.query(`delete from carts where user_id = $1`, [id]);
        await pool.query(`delete from wishlist_items where user_id = $1`, [id]);
      }
    } finally {
      await pool.end();
    }
  });

  test("a guest's cart is merged into the user's cart on sign-in (duplicates add up)", async ({ page }) => {
    // The user already has 1 mug in their own cart.
    await signIn(page, USERS.a);
    await addFromProductPage(page, "speckled-mug-set");
    await page.context().clearCookies();

    // As a guest: 2 more mugs + a vase.
    await addFromProductPage(page, "speckled-mug-set");
    await act(page, () => drawer(page).getByRole("button", { name: "Speckled Mug, Set of 2: тоо нэмэх" }).click());
    await expect(drawer(page).getByTestId("cart-subtotal")).toHaveText("294,000₮");
    await addFromProductPage(page, "dune-stoneware-vase");
    await expect(lines(drawer(page))).toHaveCount(2);

    await signIn(page, USERS.a, "/cart");
    await expect(page).toHaveURL(/\/cart$/);
    await expect(lines(page)).toHaveCount(2);
    await expect(lines(page).filter({ hasText: "Speckled Mug" })).toContainText("3"); // 1 + 2
    await expect(page.getByTestId("cart-subtotal")).toHaveText(`${(147_000 * 3 + 238_000).toLocaleString("en-US")}₮`);

    const pool = testDb();
    try {
      // One line of 3 mugs in the user's own cart (sku SMS = speckled-mug-set's only variant).
      const mine = await pool.query(
        `select ci.qty from cart_items ci join carts c on c.id = ci.cart_id join product_variants v on v.id = ci.variant_id where c.user_id = $1 and v.sku = 'SMS'`,
        [await userId(USERS.a.email)],
      );
      expect(mine.rows.map((x) => x.qty)).toEqual([3]);
    } finally {
      await pool.end();
    }
  });

  test("wishlist: heart a product, see it on /wishlist, remove it", async ({ page }) => {
    await signIn(page, USERS.a, "/products/waffle-wool-throw");
    const heart = page.getByRole("button", { name: "Waffle Wool Throw: хадгалах" });
    // Right after sign-in the page is a fresh load: wait until the signed-in state has streamed in and hydrated
    // (the header shows the account avatar), then wait for the action itself — navigating away would abort it.
    await expect(page.getByRole("banner").getByRole("link", { name: /Миний бүртгэл/ })).toBeVisible();
    await page.waitForLoadState("networkidle").catch(() => {});
    await act(page, () => heart.click());
    await expect(heart).toHaveAttribute("aria-pressed", "true");
    await page.goto("/wishlist");
    await expect(page.getByRole("heading", { name: "Waffle Wool Throw" })).toBeVisible();
    await page.waitForLoadState("networkidle").catch(() => {});
    await act(page, () => page.getByRole("button", { name: "Waffle Wool Throw: хадгалах" }).click());
    await expect(page.getByText("Хадгалсан бараа алга")).toBeVisible(); // the page refreshes its server-rendered grid
  });
});
