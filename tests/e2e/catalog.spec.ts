// Phase 3 acceptance: a filtered URL restores the same results; Cyrillic search works.
import { expect, test, type Page } from "@playwright/test";

/** Product names in the grid, in order. Waits for the streamed (Suspense) listing to be on screen first. */
async function gridNames(page: Page) {
  const titles = page.getByRole("region", { name: "Бараанууд" }).locator("article h3");
  await expect(titles.first()).toBeVisible();
  return titles.allInnerTexts();
}

test("signed-out header offers sign-in", async ({ page }) => {
  await page.goto("/");
  const signIn = page.getByRole("banner").getByRole("link", { name: "Нэвтрэх" });
  await expect(signIn).toBeVisible();
  await signIn.click();
  await expect(page).toHaveURL(/\/auth\/sign-in$/);
  await expect(page.getByRole("heading", { name: "Нэвтрэх" })).toBeVisible();
});

test("home shows categories, featured products and the gift edit", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /Өдөр тутмын амьдралд зориулсан/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Керамик/ }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Онцлох цуглуулга" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Бэлгийн сонголт/ })).toBeVisible();
});

test("a filtered URL restores the same results, sort and form state after reload", async ({ page }) => {
  const url = "/products?category=knitwear&size=M&sort=price-desc";
  await page.goto(url);
  const first = await gridNames(page);
  expect(first).toEqual(["Cable-Knit Cardigan", "Merino Crew Sweater"]); // knitwear in size M, priciest first
  await expect(page.getByRole("radio", { name: /Сүлжмэл хувцас/ })).toBeChecked();
  await expect(page.getByRole("combobox", { name: "Эрэмбэ:" })).toHaveValue("price-desc");

  await page.reload();
  expect(await gridNames(page)).toEqual(first);
  await expect(page.getByText("Размер M")).toBeVisible(); // active filter chip
});

test("changing a filter in the UI updates the URL, and that URL reproduces the page", async ({ page }) => {
  await page.goto("/products");
  await page.getByRole("radio", { name: /Керамик/ }).check();
  await expect(page).toHaveURL(/category=ceramics/);
  await page.getByRole("combobox", { name: "Эрэмбэ:" }).selectOption("price-asc");
  await expect(page).toHaveURL(/sort=price-asc/);
  const names = await gridNames(page);
  expect(names[0]).toBe("Speckled Mug, Set of 2");

  const fresh = await (await page.context().browser()!.newContext()).newPage();
  await fresh.goto(page.url());
  expect(await gridNames(fresh)).toEqual(names);
});

test("pagination keeps the filters and is part of the URL", async ({ page }) => {
  await page.goto("/products?sort=price-asc");
  await expect(page.getByText("12 бараа")).toBeVisible();
  expect(await gridNames(page)).toHaveLength(9);
  await page.getByRole("link", { name: "2-р хуудас" }).click();
  await expect(page).toHaveURL(/sort=price-asc&page=2|page=2.*sort=price-asc/);
  expect(await gridNames(page)).toHaveLength(3);
});

test("Cyrillic search: full-text, prefix and category name", async ({ page }) => {
  await page.goto(`/products?q=${encodeURIComponent("ваар")}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("“ваар” хайлтын илэрц");
  expect((await gridNames(page)).sort()).toEqual(["Dune Stoneware Vase", "Terra Vase Trio"]);

  await page.goto(`/products?q=${encodeURIComponent("ГЭРЭЛТҮҮЛЭГ")}`); // category name, any case
  expect((await gridNames(page)).sort()).toEqual(["Pleated Linen Table Lamp", "Travertine Dome Lamp"]);
});

test("header combobox suggests products and opens the full search on Enter", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("banner").getByRole("combobox", { name: "Бараа хайх" });
  await box.fill("сүлжмэл");
  const list = page.getByRole("listbox", { name: "Хайлтын санал" });
  await expect(list.getByRole("option", { name: "Сүлжмэл хувцас Ангилал" })).toBeVisible(); // the category
  await expect(list.getByRole("option", { name: /Merino Crew Sweater/ })).toBeVisible(); // a product in it
  await box.press("Enter");
  await expect(page).toHaveURL(/\/products\?q=/);
  expect(await gridNames(page)).toContain("Merino Crew Sweater");
});

test("product page: a size is required; a color without its own photo keeps the gallery", async ({ page }) => {
  await page.goto("/products/merino-crew-sweater");
  await expect(page.getByRole("heading", { level: 1, name: "Merino Crew Sweater" })).toBeVisible();
  await page.getByRole("button", { name: "Сагсанд нэмэх" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Размераа сонгоно уу." })).toBeVisible();
  await expect(page.getByRole("button", { name: "XL" })).toBeDisabled(); // sold out

  await page.getByRole("button", { name: "Charcoal" }).click();
  await expect(page.getByRole("button", { name: "Charcoal" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('img[src*="l-merino-crew-sweater"]').first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Хамт сайхан зохицоно" })).toBeVisible();
});

test("unknown product and category show the shop's 404", async ({ page }) => {
  for (const path of ["/products/no-such-thing", "/categories/no-such-thing", "/no/such/page"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Энэ өрөө хоосон байна" }), path).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first(), path).toBeAttached();
  }
});
