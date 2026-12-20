import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/auth/safe-next";

describe("safeNext", () => {
  it.each(["/account", "/account/orders/1001", "/products?color=Oat&page=2", "/checkout/pay/1001#qr"])("keeps on-site path %s", (p) => {
    expect(safeNext(p)).toBe(p);
  });

  it.each([
    null,
    undefined,
    "",
    "account",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\\/evil.example",
    "javascript:alert(1)",
    "/a\nb",
    "/a\\b",
    `/${"x".repeat(600)}`,
  ])("rejects %j", (p) => {
    expect(safeNext(p)).toBeNull();
  });
});
