// Callback signature (Verify.MN docs/callback.md): HMAC-SHA256(secret, "<t>.<path>?<query>") over the raw,
// not percent-decoded, path and query; ±5 minutes; current or previous secret during rotation.
import { describe, expect, it } from "vitest";
import { rawPathAndQuery, sign, signatureHeader, verifySignature } from "@/lib/verifymn/signature";

const SECRET = "current-secret-0123456789abcdef";
const OLD = "previous-secret-0123456789abcdef";
const now = 1_800_000_000;
const path = "/api/verify/qpay/callback?order=1042&invoiceId=b7e2&status=PAID&amount=180000&paidAt=2026-10-12T06%3A31%3A02.000Z";

describe("verifySignature", () => {
  it("accepts a valid signature", () => {
    expect(verifySignature(signatureHeader(SECRET, path, now), path, [SECRET], now)).toEqual({ ok: true, secretIndex: 0 });
  });

  it("rejects a wrong signature, a wrong secret and a tampered query", () => {
    expect(verifySignature(`t=${now},s=${"0".repeat(64)}`, path, [SECRET], now)).toEqual({ ok: false, reason: "mismatch" });
    expect(verifySignature(signatureHeader("some-other-secret-123456", path, now), path, [SECRET], now)).toMatchObject({ ok: false });
    expect(verifySignature(signatureHeader(SECRET, path, now), path.replace("180000", "100"), [SECRET], now)).toEqual({ ok: false, reason: "mismatch" });
  });

  it("rejects a signature 6 minutes old (and from 6 minutes in the future); accepts 4 minutes", () => {
    expect(verifySignature(signatureHeader(SECRET, path, now - 360), path, [SECRET], now)).toEqual({ ok: false, reason: "stale" });
    expect(verifySignature(signatureHeader(SECRET, path, now + 360), path, [SECRET], now)).toEqual({ ok: false, reason: "stale" });
    expect(verifySignature(signatureHeader(SECRET, path, now - 240), path, [SECRET], now)).toMatchObject({ ok: true });
  });

  it("accepts the previous secret while rotating", () => {
    expect(verifySignature(signatureHeader(OLD, path, now), path, [SECRET, OLD], now)).toEqual({ ok: true, secretIndex: 1 });
    expect(verifySignature(signatureHeader(OLD, path, now), path, [SECRET, undefined], now)).toMatchObject({ ok: false });
  });

  it("rejects missing and malformed headers", () => {
    expect(verifySignature(null, path, [SECRET], now)).toEqual({ ok: false, reason: "missing" });
    expect(verifySignature("t=abc,s=xyz", path, [SECRET], now)).toEqual({ ok: false, reason: "malformed" });
    expect(verifySignature(`t=${now}`, path, [SECRET], now)).toEqual({ ok: false, reason: "malformed" });
  });

  it("signs percent-encoded queries as received: the decoded form does not verify", () => {
    const encoded = "/api/verify/qpay/callback?order=1042&note=%D0%B0%20b%2Fc&invoiceId=x%2By&status=PAID";
    const header = `t=${now},s=${sign(SECRET, now, encoded)}`;
    expect(verifySignature(header, encoded, [SECRET], now)).toMatchObject({ ok: true });
    expect(verifySignature(header, decodeURIComponent(encoded), [SECRET], now)).toMatchObject({ ok: false });
  });

  it("no query → no '?' in the signed string", () => {
    expect(sign(SECRET, now, "/paid")).not.toBe(sign(SECRET, now, "/paid?"));
  });
});

describe("rawPathAndQuery", () => {
  it("keeps the path and query byte for byte, drops origin and fragment", () => {
    expect(rawPathAndQuery("https://shop.mn/api/cb?a=%2F%20x&b=%D0%B0#frag")).toBe("/api/cb?a=%2F%20x&b=%D0%B0");
    expect(rawPathAndQuery("http://localhost:3000/paid")).toBe("/paid");
    expect(rawPathAndQuery("http://localhost:3000")).toBe("/");
  });
});
