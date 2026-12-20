// Phase 9: the main pages on a phone (390px) and a desktop (1440px): no horizontal overflow, key UI visible.
// Screenshots go to test-results/screens/ for a visual check (cleared on the next run).
import { expect, test, type Page } from "@playwright/test";
import { signIn, USERS } from "./helpers";

const VIEWPORTS = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

const PUBLIC_PAGES: { name: string; path: string; check: (p: Page) => Promise<void> }[] = [
  { name: "home", path: "/", check: (p) => expect(p.getByRole("banner")).toBeVisible() },
  { name: "products", path: "/products", check: (p) => expect(p.getByRole("heading", { level: 1 })).toBeVisible() },
  { name: "category", path: "/categories/ceramics", check: (p) => expect(p.getByRole("heading", { name: "Керамик", level: 1 })).toBeVisible() },
  { name: "product", path: "/products/speckled-mug-set", check: (p) => expect(p.getByRole("button", { name: "Сагсанд нэмэх" })).toBeVisible() },
  { name: "cart-empty", path: "/cart", check: (p) => expect(p.getByText("Таны сагс хоосон байна")).toBeVisible() },
  { name: "sign-in", path: "/auth/sign-in", check: (p) => expect(p.getByRole("button", { name: "Нэвтрэх", exact: true })).toBeVisible() },
  { name: "legal-privacy", path: "/legal/privacy", check: (p) => expect(p.getByRole("heading", { name: "Нууцлалын бодлого", level: 1 })).toBeVisible() },
  { name: "not-found", path: "/no-such-page", check: (p) => expect(p.getByRole("heading", { name: "Энэ өрөө хоосон байна" })).toBeVisible() },
];

async function noHorizontalOverflow(page: Page, label: string) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(scroll, `${label}: page is wider than the viewport`).toBeLessThanOrEqual(width);
}

for (const vp of VIEWPORTS) {
  test.describe(`${vp.name} ${vp.width}px`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("public pages fit the screen", async ({ page }) => {
      test.setTimeout(180_000);
      for (const p of PUBLIC_PAGES) {
        await page.goto(p.path);
        await p.check(page);
        await page.waitForLoadState("load");
        await noHorizontalOverflow(page, p.path);
        await page.screenshot({ path: `test-results/screens/${vp.name}-${p.name}.png`, fullPage: true });
      }
    });

    test("navigation: menu on the phone, links on the desktop", async ({ page }) => {
      await page.goto("/");
      if (vp.width < 768) {
        await page.getByRole("button", { name: "Цэс нээх" }).click();
        await expect(page.getByRole("dialog").getByRole("link", { name: "Нэвтрэх / Бүртгүүлэх" })).toBeVisible();
        await page.screenshot({ path: `test-results/screens/${vp.name}-menu.png` });
      } else {
        await expect(page.getByRole("banner").getByRole("link", { name: "Бүх бараа" }).first()).toBeVisible();
      }
    });

    test("signed-in pages fit the screen", async ({ page }) => {
      test.setTimeout(120_000);
      await signIn(page, USERS.a, "/account");
      for (const path of ["/account", "/account/orders", "/wishlist"]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.waitForLoadState("load");
        await noHorizontalOverflow(page, path);
        await page.screenshot({ path: `test-results/screens/${vp.name}-${path.slice(1).replaceAll("/", "-")}.png`, fullPage: true });
      }
    });
  });
}
