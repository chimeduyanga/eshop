// Callback signature (https://verify.mn/docs/callback.md):
//   x-verify-signature: t=<unix seconds>,s=<64 lowercase hex>
//   s = HMAC-SHA256(secret, "<t>.<path>?<query>")  — path and query exactly as received, NOT percent-decoded;
//   no "?" when there is no query. Rejected when |now − t| > 5 minutes.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SIGNATURE_HEADER = "x-verify-signature";
export const SIGNATURE_TOLERANCE_SEC = 5 * 60;

export function sign(secret: string, t: number, pathAndQuery: string) {
  return createHmac("sha256", secret).update(`${t}.${pathAndQuery}`).digest("hex");
}

export function signatureHeader(secret: string, pathAndQuery: string, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},s=${sign(secret, t, pathAndQuery)}`;
}

/**
 * The raw path + query of a request URL, without decoding or re-encoding anything.
 * `new URL()` would normalise some characters, so we cut the string instead.
 */
export function rawPathAndQuery(url: string) {
  const start = url.indexOf("/", url.indexOf("//") + 2);
  const raw = start === -1 ? "/" : url.slice(start);
  const hash = raw.indexOf("#");
  return hash === -1 ? raw : raw.slice(0, hash);
}

export type SignatureCheck = { ok: true; secretIndex: number } | { ok: false; reason: "missing" | "malformed" | "stale" | "mismatch" };

/** Accepts any of `secrets` (current first, then the previous one while rotating). */
export function verifySignature(header: string | null, pathAndQuery: string, secrets: (string | undefined)[], nowSec = Math.floor(Date.now() / 1000)): SignatureCheck {
  if (!header) return { ok: false, reason: "missing" };
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  const s = parts.s;
  if (!Number.isSafeInteger(t) || !s || !/^[0-9a-f]{64}$/.test(s)) return { ok: false, reason: "malformed" };
  if (Math.abs(nowSec - t) > SIGNATURE_TOLERANCE_SEC) return { ok: false, reason: "stale" };
  const given = Buffer.from(s, "hex");
  const usable = secrets.filter((x): x is string => !!x);
  for (let i = 0; i < usable.length; i++) {
    if (timingSafeEqual(given, Buffer.from(sign(usable[i], t, pathAndQuery), "hex"))) return { ok: true, secretIndex: i };
  }
  return { ok: false, reason: "mismatch" };
}
