// Phase 9: legal pages, footer links, sitemap/robots, share image, noindex on private areas.
import { expect, test } from "@playwright/test";

test("legal pages render with the lawyer-review banner and are linked from the footer", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  for (const [name, path, heading] of [
    ["Үйлчилгээний нөхцөл", "/legal/terms", "Үйлчилгээний нөхцөл"],
    ["Нууцлалын бодлого", "/legal/privacy", "Нууцлалын бодлого"],
    ["Хүргэлт ба буцаалт", "/legal/shipping-returns", "Хүргэлт ба буцаалт"],
  ] as const) {
    await expect(footer.getByRole("link", { name })).toHaveAttribute("href", path);
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    await expect(page.getByRole("note")).toContainText("хуульчаар хянуулах");
    await expect(page).toHaveTitle(`${heading} · Maison`);
    await page.goto("/");
  }
  // The privacy policy names every processor that receives personal data.
  await page.goto("/legal/privacy");
  for (const processor of ["Neon", "Vercel", "Verify.MN", "Resend", "OpenAI", "Fingerprint", "ImageKit"]) {
    await expect(page.getByRole("article").getByText(new RegExp(`^${processor} `)).first(), processor).toBeVisible();
  }
});

test("unknown legal page is a 404", async ({ page }) => {
  await page.goto("/legal/nope");
  await expect(page.getByRole("heading", { name: "Энэ өрөө хоосон байна" })).toBeVisible();
});

test("sitemap and robots", async ({ request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  for (const path of ["/products/speckled-mug-set", "/categories/ceramics", "/legal/privacy"]) expect(xml).toContain(path);
  expect(xml).not.toContain("/admin");

  const robots = await (await request.get("/robots.txt")).text();
  for (const path of ["/admin", "/account", "/checkout", "/api"]) expect(robots).toContain(`Disallow: ${path}`);
  expect(robots).toMatch(/Sitemap: .+\/sitemap\.xml/);
});

test("share image: site default, and products with SVG photos fall back to it", async ({ page, request }) => {
  await page.goto("/");
  const home = await page.locator('meta[property="og:image"]').first().getAttribute("content");
  expect(home).toMatch(/\/og\.png$/);
  const img = await request.get("/og.png");
  expect(img.headers()["content-type"]).toBe("image/png");

  await page.goto("/products/speckled-mug-set");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Speckled|аяга|Mug/i);
  const product = await page.locator('meta[property="og:image"]').first().getAttribute("content");
  expect(product).not.toMatch(/\.svg/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/products\/speckled-mug-set$/);
});

test("private areas are noindex", async ({ page }) => {
  for (const path of ["/auth/sign-in", "/cart", "/legal/terms"]) {
    await page.goto(path);
    const noindex = page.locator('meta[name="robots"][content*="noindex"]');
    if (path === "/legal/terms") await expect(noindex).toHaveCount(0);
    else await expect(noindex.first(), path).toBeAttached();
  }
});
