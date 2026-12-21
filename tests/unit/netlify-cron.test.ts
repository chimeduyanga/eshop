import { describe, expect, it, vi } from "vitest";
import { callReconcile, config } from "../../netlify/functions/reconcile.mts";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("Netlify scheduled reconcile", () => {
  it("runs every 5 minutes, like vercel.json", () => {
    expect(config.schedule).toBe("*/5 * * * *");
  });

  it("calls the cron route on the app URL with the bearer secret", async () => {
    const fetchMock = vi.fn(async () => ok({ checked: 2 }));
    const report = await callReconcile({ NEXT_PUBLIC_APP_URL: "https://maison.example", CRON_SECRET: "s".repeat(32) }, fetchMock as unknown as typeof fetch);
    expect(report).toEqual({ checked: 2 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe("https://maison.example/api/cron/reconcile");
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${"s".repeat(32)}`);
  });

  it("falls back to Netlify's URL", async () => {
    const fetchMock = vi.fn(async () => ok({}));
    await callReconcile({ URL: "https://maison.netlify.app", CRON_SECRET: "x".repeat(16) }, fetchMock as unknown as typeof fetch);
    expect(String((fetchMock.mock.calls[0] as unknown as [URL])[0])).toBe("https://maison.netlify.app/api/cron/reconcile");
  });

  it("fails loudly on missing settings or a refused call", async () => {
    await expect(callReconcile({ CRON_SECRET: "x".repeat(16) })).rejects.toThrow(/URL/);
    await expect(callReconcile({ URL: "https://a.example" })).rejects.toThrow(/CRON_SECRET/);
    const refused = vi.fn(async () => new Response("unauthorized", { status: 401 }));
    await expect(callReconcile({ URL: "https://a.example", CRON_SECRET: "x".repeat(16) }, refused as unknown as typeof fetch)).rejects.toThrow(/401/);
  });
});
