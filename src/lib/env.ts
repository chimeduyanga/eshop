import "server-only";
import { z } from "zod";
import { deployEnv } from "@/lib/deploy-env";

// Env is validated per feature, on first use: a missing/invalid variable fails loudly where it is needed,
// and a feature that isn't configured yet (OpenAI before phase 8, Resend before phase 9) doesn't break the rest.
// Secrets live only in .env / the host's env settings (Vercel or Netlify) — never in code, logs or chat.
// DEPLOY_ENV is not read from the environment: lazy() fills it from deployEnv() (APP_ENV / VERCEL_ENV / Netlify CONTEXT).

const payments = z
  .object({
    NEXT_PUBLIC_APP_URL: z.url(),
    VERIFY_MN_MODE: z.enum(["live", "mock"]).default("mock"),
    VERIFY_MN_API_KEY: z.string().optional(),
    VERIFY_MN_CALLBACK_SECRET: z.string().min(16),
    VERIFY_MN_CALLBACK_SECRET_PREVIOUS: z
      .string()
      .optional()
      .transform((v) => v || undefined)
      .pipe(z.string().min(16).optional()),
    EBARIMT_ENABLED: z.stringbool().default(false),
    CRON_SECRET: z.string().min(16),
    DEPLOY_ENV: z.enum(["production", "preview", "development"]).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.DEPLOY_ENV === "production" && v.VERIFY_MN_MODE === "mock") {
      ctx.addIssue({ code: "custom", path: ["VERIFY_MN_MODE"], message: "mock mode is not allowed in production" });
    }
    if (v.VERIFY_MN_MODE === "live" && !v.VERIFY_MN_API_KEY?.startsWith("vrf_")) {
      ctx.addIssue({ code: "custom", path: ["VERIFY_MN_API_KEY"], message: "a vrf_… key is required when VERIFY_MN_MODE=live" });
    }
  });

const media = z.object({
  NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT: z.url(),
  NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY: z.string().min(1),
  IMAGEKIT_PRIVATE_KEY: z.string().min(1),
});

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

// AI stylist (phase 8). AI_MODE=mock answers from the catalog without calling OpenAI and accepts a browser-made
// visitor id instead of Fingerprint — development only: in production both must be real.
const ai = z
  .object({
    AI_MODE: z.enum(["live", "mock"]).default("mock"),
    OPENAI_API_KEY: z.preprocess(blankToUndefined, z.string().startsWith("sk-").optional()),
    FINGERPRINT_SECRET_API_KEY: z.preprocess(blankToUndefined, z.string().min(1).optional()),
    NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY: z.preprocess(blankToUndefined, z.string().min(1).optional()),
    NEXT_PUBLIC_FINGERPRINT_REGION: z.preprocess(blankToUndefined, z.enum(["us", "eu", "ap"]).default("ap")),
    FINGERPRINT_RULESET_ID: z.preprocess(blankToUndefined, z.string().min(1).optional()),
    DEPLOY_ENV: z.enum(["production", "preview", "development"]).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.AI_MODE === "live" && !v.OPENAI_API_KEY) ctx.addIssue({ code: "custom", path: ["OPENAI_API_KEY"], message: "required when AI_MODE=live" });
    if (v.DEPLOY_ENV === "production") {
      if (v.AI_MODE === "mock") ctx.addIssue({ code: "custom", path: ["AI_MODE"], message: "mock mode is not allowed in production" });
      if (!v.FINGERPRINT_SECRET_API_KEY) ctx.addIssue({ code: "custom", path: ["FINGERPRINT_SECRET_API_KEY"], message: "required in production" });
    }
  });

// Email (phase 9). Without RESEND_API_KEY (dev/preview) messages are rendered and recorded as "skipped", not sent.
const email = z
  .object({
    RESEND_API_KEY: z.preprocess(blankToUndefined, z.string().startsWith("re_").optional()),
    EMAIL_FROM: z.string().min(3),
    ADMIN_ALERT_EMAIL: z.preprocess(blankToUndefined, z.email().optional()),
    NEXT_PUBLIC_APP_URL: z.url(),
    DEPLOY_ENV: z.enum(["production", "preview", "development"]).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.DEPLOY_ENV === "production") {
      if (!v.RESEND_API_KEY) ctx.addIssue({ code: "custom", path: ["RESEND_API_KEY"], message: "required in production" });
      if (!v.ADMIN_ALERT_EMAIL) ctx.addIssue({ code: "custom", path: ["ADMIN_ALERT_EMAIL"], message: "required in production" });
    }
  });

function lazy<T extends z.ZodType>(name: string, schema: T) {
  let value: z.infer<T> | undefined;
  return (): z.infer<T> => {
    if (value) return value;
    const r = schema.safeParse({ ...process.env, DEPLOY_ENV: deployEnv() });
    if (!r.success) {
      // Names only — never values.
      const fields = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new Error(`Invalid ${name} environment (see .env.example): ${fields}`);
    }
    return (value = r.data);
  };
}

/** Launch check (scripts/check-launch.ts): every feature validated as if in production. Names only. */
export function productionEnvIssues(env: Record<string, string | undefined>) {
  const asProduction = { ...env, DEPLOY_ENV: "production" };
  const features = { payments, media, ai, email } as const;
  return Object.entries(features).flatMap(([name, schema]) => {
    const r = schema.safeParse(asProduction);
    return r.success ? [] : r.error.issues.map((i) => `${name}: ${i.path.join(".") || "(env)"} — ${i.message}`);
  });
}

export const paymentsEnv = lazy("payments", payments);
export const mediaEnv = lazy("media", media);
export const aiEnv = lazy("AI", ai);
export const emailEnv = lazy("email", email);
