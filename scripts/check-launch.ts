// Pre-launch check (docs/LAUNCH.md). Validates the PRODUCTION environment and the placeholders that must be
// replaced before launch. Prints variable NAMES only — never values.
//
//   vercel env pull .env.production.local --environment=production
//   npm run check:launch                      # reads .env.production.local
//   npm run check:launch -- path/to/envfile
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { productionEnvIssues } from "../src/lib/env.ts";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "../src/lib/constants.ts";

const file = process.argv[2] ?? ".env.production.local";
if (!existsSync(file)) {
  console.error(`No ${file}. Pull it first: vercel env pull .env.production.local --environment=production`);
  process.exit(2);
}
const env = parseEnv(readFileSync(file, "utf8")) as Record<string, string | undefined>;
const has = (k: string) => !!env[k]?.trim();

const errors: string[] = productionEnvIssues(env);
const warnings: string[] = [];

// Database and auth (read directly by src/db and src/lib/auth, outside the feature schemas).
for (const k of ["DATABASE_URL", "DATABASE_URL_UNPOOLED", "NEON_AUTH_BASE_URL", "NEON_AUTH_COOKIE_SECRET"]) if (!has(k)) errors.push(`auth/db: ${k} — missing`);
if (has("NEON_AUTH_COOKIE_SECRET") && env.NEON_AUTH_COOKIE_SECRET!.length < 32) errors.push("auth: NEON_AUTH_COOKIE_SECRET — shorter than 32 characters");

const appUrl = env.NEXT_PUBLIC_APP_URL ?? "";
if (!appUrl.startsWith("https://")) errors.push("site: NEXT_PUBLIC_APP_URL — must be https (QPay callbacks are https-only)");
if (/localhost|\.vercel\.app/.test(appUrl)) warnings.push("site: NEXT_PUBLIC_APP_URL — still a localhost/vercel.app address, not your own domain");
if (env.SHOW_SAMPLE_CONTENT !== "false") errors.push("content: SHOW_SAMPLE_CONTENT — must be false in production (sample reviews are fabricated)");
if (env.EBARIMT_ENABLED !== "true") warnings.push("ebarimt: EBARIMT_ENABLED — not true; receipts will not be issued (required for a VAT payer)");
if (/yourdomain|example\.(com|mn)/i.test(env.EMAIL_FROM ?? "")) errors.push("email: EMAIL_FROM — still the example address");
if (!has("NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY")) errors.push("ai: NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY — missing");
if (has("VERIFY_MN_CALLBACK_SECRET_PREVIOUS")) warnings.push("payments: VERIFY_MN_CALLBACK_SECRET_PREVIOUS — set; remove it once the secret rotation is finished");
if (env.CRON_SECRET && env.CRON_SECRET === env.VERIFY_MN_CALLBACK_SECRET) errors.push("secrets: CRON_SECRET and VERIFY_MN_CALLBACK_SECRET — must differ");

// Placeholders in code (ASSUMPTION E2).
if (SUPPORT_EMAIL === "tuslamj@maison.mn" || SUPPORT_PHONE === "7700-0000") warnings.push("content: SUPPORT_EMAIL / SUPPORT_PHONE in src/lib/constants.ts — placeholder values");
const legal = readFileSync(new URL("../src/lib/legal.ts", import.meta.url), "utf8");
const brackets = legal.match(/\[[^\]\n]{2,}\]/g)?.length ?? 0;
if (brackets > 0) warnings.push(`legal: src/lib/legal.ts — ${brackets} [bracketed] placeholders left; have a lawyer review and fill them`);
const footer = readFileSync(new URL("../src/components/shop/footer.tsx", import.meta.url), "utf8");
const year = Number(footer.match(/COPYRIGHT_YEAR = (\d{4})/)?.[1]);
if (year && year < new Date().getFullYear()) warnings.push(`content: COPYRIGHT_YEAR in footer.tsx is ${year}`);

for (const e of errors) console.log(`✗ ${e}`);
for (const w of warnings) console.log(`! ${w}`);
console.log(`\n${errors.length} error(s), ${warnings.length} warning(s) — ${file}`);
process.exit(errors.length ? 1 : 0);
