// Phase 8 mandatory tests (Implementation Plan phase 8.5): the free-message limit holds under parallel requests;
// Fingerprint verdicts; the stylist's tools and mock answers.
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Event } from "@fingerprint/node-sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import type { AppDb } from "@/db/types";
import { FREE_CHAT_MESSAGES, splitNdjson, type ChatOrder } from "@/lib/ai";
import { reviewSummary } from "@/lib/review";
import { creditsLeft, refundCredit, takeCredit } from "@/server/ai-credits";
import { visitorFromEvent } from "@/server/fingerprint";
import { buildTools, mockStylist, parseBudget, toolEvent, type StylistProduct } from "@/server/stylist-core";

const client = new PGlite({ extensions: { pg_trgm } });
const db = drizzle({ client, schema: s }) as unknown as AppDb;

beforeAll(async () => {
  await client.exec(`create schema neon_auth; create table neon_auth."user" (id uuid primary key, name text not null, email text not null, role text);`);
  await migrate(drizzle({ client, schema: s }), { migrationsFolder: "./drizzle" });
}, 30_000);
beforeEach(async () => {
  await client.exec(`delete from ai_usage;`);
});

describe("free stylist messages (ai_usage)", () => {
  it("10 parallel requests from one visitor: exactly 3 get a credit", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => takeCredit(db, "v1", "chat", FREE_CHAT_MESSAGES)));
    expect(results.filter((r) => r !== null)).toHaveLength(3);
    expect(results.filter((r) => r !== null).sort()).toEqual([0, 1, 2]);
    expect(await creditsLeft(db, "v1", "chat", FREE_CHAT_MESSAGES)).toBe(0);
    const [row] = (await client.query<{ count: number }>(`select count from ai_usage where visitor_id = 'v1'`)).rows;
    expect(row.count).toBe(3); // a refused request never increments
  });

  it("visitors and features are counted separately; a refund gives one back", async () => {
    expect(await takeCredit(db, "v1", "chat", 3)).toBe(2);
    expect(await takeCredit(db, "v2", "chat", 3)).toBe(2);
    expect(await takeCredit(db, "v1", "other", 3)).toBe(2);
    expect(await takeCredit(db, "v1", "chat", 3)).toBe(1);
    await refundCredit(db, "v1", "chat");
    expect(await creditsLeft(db, "v1", "chat", 3)).toBe(2);
    await refundCredit(db, "v9", "chat"); // no row: nothing happens
    expect(await creditsLeft(db, "v9", "chat", 3)).toBe(3);
  });

  it("yesterday's messages don't count today (Ulaanbaatar day)", async () => {
    await client.exec(`insert into ai_usage (visitor_id, feature, day, count) values ('v1', 'chat', ((now() at time zone 'Asia/Ulaanbaatar')::date - 1), 3)`);
    expect(await creditsLeft(db, "v1", "chat", 3)).toBe(3);
    expect(await takeCredit(db, "v1", "chat", 3)).toBe(2);
  });
});

describe("Fingerprint verdict", () => {
  const base = { source: "device", event_id: "e", timestamp: 1_000_000, bot: "not_detected", replayed: false, identification: { visitor_id: "abc" } } as unknown as Event;
  const at = (patch: Record<string, unknown>) => visitorFromEvent({ ...base, ...patch } as Event, 1_000_000 + 1000);

  it("a fresh human device event gives its visitor id", () => {
    expect(at({})).toEqual({ ok: true, visitorId: "abc" });
  });
  it("bots, replays, blocked or stale events and missing bot results are refused", () => {
    expect(at({ bot: "bad" })).toMatchObject({ ok: false, reason: "bot:bad" });
    expect(at({ bot: "good" })).toMatchObject({ ok: false, reason: "bot:good" });
    expect(at({ bot: undefined })).toMatchObject({ ok: false, reason: "no_bot_result" });
    expect(at({ replayed: true })).toMatchObject({ ok: false, reason: "replayed" });
    expect(at({ rule_action: { type: "block" } })).toMatchObject({ ok: false, reason: "blocked_by_rule" });
    expect(at({ source: "edge" })).toMatchObject({ ok: false, reason: "not_device" });
    expect(visitorFromEvent(base, 1_000_000 + 6 * 60_000)).toMatchObject({ ok: false, reason: "stale" });
    expect(visitorFromEvent(null)).toMatchObject({ ok: false });
  });
});

const product = (slug: string, name: string, categoryName: string, priceMnt: number, description: string, extra: Partial<StylistProduct> = {}): StylistProduct => ({
  id: slug.length,
  slug,
  name,
  categoryName,
  image: null,
  priceMnt,
  ratingAvg: 4.5,
  ratingCount: 2,
  stock: 10,
  quickAddVariantId: 1,
  compareAtMnt: null,
  description,
  highlights: [],
  tags: [],
  colors: [],
  sizes: [],
  specs: [],
  ...extra,
});
const CATALOG = [
  product("lamp", "Pleated Linen Table Lamp", "Гэрэлтүүлэг", 522_000, "Маалинган бүрхүүлтэй ширээний гэрэл."),
  product("mug", "Speckled Mug, Set of 2", "Керамик", 147_000, "Цэгэн хээтэй хоёр том аяга."),
  product("beanie", "Cashmere Rib Beanie", "Аксессуар", 203_000, "Цэвэр ноолуураар сүлжсэн малгай."),
  product("cardigan", "Cable-Knit Cardigan", "Сүлжмэл хувцас", 588_000, "Ноосоор сүлжсэн кардиган."),
  product("chair", "Cove Bouclé Lounge Chair", "Тавилга", 4_515_000, "Амрах сандал.", { stock: 0 }),
];
const ORDERS: ChatOrder[] = [
  { id: 12, number: "ORD-12", status: "shipped", statusLabel: "Хүргэлтэд гарсан", carrier: "Монгол шуудан", trackingNumber: "MN1", totalMnt: 154_000 },
  { id: 7, number: "ORD-7", status: "delivered", statusLabel: "Хүргэгдсэн", carrier: null, trackingNumber: null, totalMnt: 100_000 },
];
const ask = (text: string, signedIn = false, orders: ChatOrder[] = []) => mockStylist([{ role: "user", content: text }], CATALOG, orders, signedIn);

describe("mock stylist", () => {
  it("reads budgets in Mongolian notations", () => {
    expect(parseBudget("350,000₮-өөс доош бэлэг")).toBe(350_000);
    expect(parseBudget("1 сая хүртэл")).toBe(1_000_000);
    expect(parseBudget("1.5 сая")).toBe(1_500_000);
    expect(parseBudget("500к")).toBe(500_000);
    expect(parseBudget("200 мянгаар")).toBe(200_000);
    expect(parseBudget("2 аяга")).toBeNull();
  });

  it("a gift under the budget: only in-stock products under it, products before text", () => {
    const events = ask("350,000₮-өөс доош бэлэг");
    expect(events[0].type).toBe("products");
    const shown = events[0].type === "products" ? events[0].products : [];
    expect(shown.length).toBe(2); // mug + beanie: the number "350" must not act as a keyword
    expect(shown.every((p) => p.priceMnt <= 350_000)).toBe(true);
    expect(events.at(-1)?.type).toBe("text");
  });

  it("matches Mongolian words to the catalog (light → lamp, warm → knitwear)", () => {
    const light = ask("Уншлагын буланд гэрэл");
    expect(light[0].type === "products" && light[0].products[0].slug).toBe("lamp");
    const warm = ask("Аль сүлжмэл нь илүү дулаан бэ?");
    const slugs = warm[0].type === "products" ? warm[0].products.map((p) => p.slug) : [];
    expect(slugs).toEqual(expect.arrayContaining(["cardigan", "beanie"]));
    expect(slugs).not.toContain("chair"); // sold out
  });

  it("order questions: sign-in prompt, the asked order, or the latest one", () => {
    expect(ask("Миний захиалга хаана явна?")).toEqual([{ type: "text", delta: expect.stringContaining("нэвтэрнэ үү") }]);
    expect(ask("Миний захиалга хаана явна?", true)[0]).toMatchObject({ type: "text", delta: expect.stringContaining("захиалга алга") });
    expect(ask("Миний захиалга хаана явна?", true, ORDERS)[0]).toMatchObject({ type: "order", order: { number: "ORD-12" } });
    expect(ask("ORD-7 захиалга?", true, ORDERS)[0]).toMatchObject({ type: "order", order: { number: "ORD-7" } });
  });

  it("asks back when nothing matches", () => {
    expect(ask("сайн уу")).toEqual([{ type: "text", delta: expect.stringContaining("төсөв") }]);
  });
});

describe("live model tools", () => {
  it("strict tool schemas; no order tool without orders", () => {
    expect(buildTools(CATALOG, []).map((t) => t.type === "function" && t.name)).toEqual(["show_products"]);
    const tools = buildTools(CATALOG, ORDERS);
    expect(tools.map((t) => t.type === "function" && t.name)).toEqual(["show_products", "show_order"]);
    expect(tools.every((t) => t.type === "function" && t.strict)).toBe(true);
  });
  it("tool calls become cards; unknown slugs/orders and bad JSON are dropped", () => {
    expect(toolEvent("show_products", JSON.stringify({ slugs: ["mug", "nope", "lamp", "beanie", "cardigan"] }), CATALOG, ORDERS)).toMatchObject({
      type: "products",
      products: [{ slug: "mug" }, { slug: "lamp" }, { slug: "beanie" }],
    });
    expect(toolEvent("show_order", JSON.stringify({ number: "ORD-12" }), CATALOG, ORDERS)).toMatchObject({ type: "order", order: { id: 12 } });
    expect(toolEvent("show_order", JSON.stringify({ number: "ORD-999" }), CATALOG, ORDERS)).toBeNull();
    expect(toolEvent("show_products", "{not json", CATALOG, ORDERS)).toBeNull();
  });
});

describe("helpers", () => {
  it("NDJSON lines split across chunks", () => {
    expect(splitNdjson('{"a":1}\n{"b"')).toEqual({ lines: ['{"a":1}'], rest: '{"b"' });
    expect(splitNdjson('{"b":2}\n\n')).toEqual({ lines: ['{"b":2}'], rest: "" });
  });
  it("mock review summary", () => {
    expect(reviewSummary(5, 2, [], [])).toBeNull();
    const text = reviewSummary(4.2, 5, [{ rating: 5, n: 3 }, { rating: 4, n: 1 }, { rating: 1, n: 1 }], ["Гоё", "Гоё", "Чанартай"])!;
    expect(text).toContain("80% нь 4–5 од");
    expect(text).toContain("«Гоё», «Чанартай»");
    expect(text).toContain("1 хүн 1–2 од");
  });
});
