// Phase 8: AI stylist (AI_MODE=mock locally), free-message limit under parallel requests, visual search (mock).
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signIn, testDb, userId, USERS } from "./helpers";

async function q<T>(text: string, params: unknown[] = []) {
  const pool = testDb();
  try {
    return (await pool.query(text, params)).rows as T[];
  } finally {
    await pool.end();
  }
}
const visitor = () => `mock_${randomUUID()}`;
const ask = (eventId: string, content: string) => ({ data: { eventId, messages: [{ role: "user", content }] } });

test.afterAll(async () => {
  await q(`delete from ai_usage where visitor_id like 'mock_%' and day >= current_date - 1`);
  const a = await userId(USERS.a.email).catch(() => null);
  if (a) await q(`delete from orders where user_id = $1 and id in (select order_id from order_events where actor = 'E2E-STYLIST')`, [a]);
});

test("10 parallel messages from one visitor: exactly 3 answered, 7 refused with 402", async ({ request }) => {
  const id = visitor();
  const responses = await Promise.all(Array.from({ length: 10 }, () => request.post("/api/chat", ask(id, "Уншлагын буланд гэрэл"))));
  const statuses = responses.map((r) => r.status()).sort();
  expect(statuses.filter((s) => s === 200)).toHaveLength(3);
  expect(statuses.filter((s) => s === 402)).toHaveLength(7);
  for (const r of responses.filter((x) => x.status() === 402)) {
    expect(r.headers()["x-credits-left"]).toBe("0");
    expect((await r.json()).error).toContain("Маргааш");
  }
  const ok = responses.filter((x) => x.status() === 200);
  expect(ok.map((r) => r.headers()["x-credits-left"]).sort()).toEqual(["0", "1", "2"]);
  // Each answer is NDJSON with product cards and text.
  const lines = (await ok[0].text()).trim().split("\n").map((l) => JSON.parse(l));
  expect(lines[0]).toMatchObject({ type: "products", products: expect.arrayContaining([expect.objectContaining({ slug: "pleated-linen-table-lamp" })]) });
  expect(lines.some((l) => l.type === "text")).toBe(true);

  const credits = await request.get(`/api/chat?eventId=${id}`);
  expect(await credits.json()).toEqual({ credits: 0, mode: "mock" });
});

test("requests without a valid visitor or with a bad body are refused (no credit taken)", async ({ request }) => {
  expect((await request.post("/api/chat", ask("not-a-visitor", "сайн уу"))).status()).toBe(403);
  expect((await request.get("/api/chat")).status()).toBe(403);
  const id = visitor();
  expect((await request.post("/api/chat", { data: { eventId: id, messages: [] } })).status()).toBe(400);
  expect((await request.post("/api/chat", { data: { eventId: id, messages: [{ role: "user", content: "x".repeat(1001) }] } })).status()).toBe(400);
  expect(await (await request.get(`/api/chat?eventId=${id}`)).json()).toMatchObject({ credits: 3 });
});

test("chat UI: open from the home page, chip → product cards, one-tap add, credits count down, closes with Esc", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "AI стилистээс асуух" }).first().click();
  const chat = page.getByRole("dialog", { name: "AI стилист" });
  await expect(chat).toBeVisible();
  await expect(chat.getByText("Жишээ горим · AI холбогдоогүй")).toBeVisible();
  await expect(chat.getByTestId("stylist-credits")).toContainText("Өнөөдөр 3 үнэгүй асуулт үлдсэн");
  await expect(chat.getByTestId("stylist-credits-badge")).toHaveText("3/3");

  await chat.getByRole("button", { name: "Уншлагын буланд гэрэл" }).click();
  const cards = chat.getByRole("list", { name: "Санал болгосон бараа" });
  await expect(cards.getByRole("link", { name: "Pleated Linen Table Lamp" })).toBeVisible();
  await expect(chat.getByTestId("stylist-answer").last()).toContainText("хамгийн их тохирох");
  await expect(chat.getByTestId("stylist-credits")).toContainText("Өнөөдөр 2 үнэгүй асуулт үлдсэн");
  await expect(chat.getByTestId("stylist-credits-badge")).toHaveText("2/3");

  await cards.getByRole("listitem").filter({ hasText: "Pleated Linen Table Lamp" }).getByRole("button", { name: "Нэмэх" }).click();
  await expect(page.getByRole("dialog", { name: "Таны сагс" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Сагсанд байгаа бараа" })).toContainText("Pleated Linen Table Lamp");
  await page.keyboard.press("Escape");

  // Typing a question works too; the third message uses the last credit and the input locks.
  await page.getByRole("button", { name: "AI стилистээс асуух" }).first().click();
  await chat.getByLabel("Стилистэд бичих").fill("1 сая хүртэл сандал");
  await chat.getByRole("button", { name: "Илгээх" }).click();
  await expect(chat.getByTestId("stylist-credits")).toContainText("Өнөөдөр 1 үнэгүй");
  await expect(chat.getByTestId("stylist-credits-badge")).toHaveText("1/3");
  await chat.getByLabel("Стилистэд бичих").fill("Ваар");
  await expect(chat.getByRole("button", { name: "Илгээх" })).toBeEnabled(); // the previous answer has finished streaming
  await chat.getByLabel("Стилистэд бичих").press("Enter");
  await expect(chat.getByTestId("stylist-credits")).toContainText("Өнөөдөр 0 үнэгүй");
  await expect(chat.getByTestId("stylist-credits-badge")).toHaveText("0/3");
  await expect(chat.getByLabel("Стилистэд бичих")).toBeDisabled();
  await expect(chat.getByLabel("Стилистэд бичих")).toHaveAttribute("placeholder", "Өнөөдрийн үнэгүй асуулт дууссан");

  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
});

test("signed in: the stylist shows the shopper's order card", async ({ page }) => {
  const a = await userId(USERS.a.email).catch(() => null);
  await signIn(page, USERS.a, "/");
  const uid = a ?? (await userId(USERS.a.email));
  const [o] = await q<{ id: number }>(
    `insert into orders (user_id, email, status, subtotal_mnt, shipping_mnt, total_mnt, shipping_address, carrier, tracking_number)
     values ($1, $2, 'shipped', 147000, 7000, 154000, $3, 'Монгол шуудан', 'MNE2E1') returning id`,
    [uid, USERS.a.email, JSON.stringify({ name: "А", phone: "99000000", city: "Улаанбаатар", district: "СБД", khoroo: "1-р хороо", line1: "1" })],
  );
  for (const st of ["pending", "paid", "processing", "shipped"]) await q(`insert into order_events (order_id, status, actor) values ($1, $2, 'E2E-STYLIST')`, [o.id, st]);

  await page.goto("/products");
  await page.getByRole("button", { name: "AI стилистээс асуух" }).click();
  const chat = page.getByRole("dialog", { name: "AI стилист" });
  await chat.getByRole("button", { name: "Миний захиалга хаана явна?" }).click();
  const card = chat.getByRole("link", { name: new RegExp(`ORD-${o.id}\\b`) });
  await expect(card).toContainText("Хүргэлтэд гарсан");
  await expect(card).toContainText("MNE2E1");
  await card.click();
  await expect(page).toHaveURL(new RegExp(`/account/orders/${o.id}$`));
  await expect(chat).toBeHidden();
});

test("visual search (mock): an example photo finds catalog products; the search box links to it", async ({ page }) => {
  await page.goto("/search/visual");
  await expect(page.getByRole("heading", { name: /Зургаар хайх/, level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Өвлийн сүлжмэл" }).click();
  await expect(page.getByText("Өнгө, материал, хэлбэрийг шинжилж байна…")).toBeVisible();
  await expect(page.getByRole("heading", { name: "4 ойролцоо бараа" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("link", { name: /Cable-Knit Cardigan/ }).first()).toBeVisible();
  await expect(page.getByText("94% төстэй")).toBeVisible();

  await page.goto("/");
  await page.getByRole("combobox", { name: "Бараа хайх" }).first().fill("ваар");
  await page.getByRole("button", { name: "Зургаар хайх" }).first().click();
  await expect(page).toHaveURL(/\/search\/visual$/);
});
