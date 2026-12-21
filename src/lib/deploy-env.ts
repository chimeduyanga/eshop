// Which deployment this is — on Vercel, on Netlify, or wherever APP_ENV is set by hand. Every production-only guard
// (no mock payments, no seeding, required email keys, noindex on previews) goes through this one function.
// Plain module, no imports: scripts run it with plain Node too.

export type DeployEnv = "production" | "preview" | "development";

const KNOWN = new Set<string>(["production", "preview", "development"]);

/** Netlify's deploy CONTEXT → our three environments (docs.netlify.com: build environment variables). */
export function fromNetlifyContext(context: string | undefined): DeployEnv | undefined {
  if (context === "production") return "production";
  if (context === "deploy-preview" || context === "branch-deploy") return "preview";
  if (context === "dev") return "development";
  return undefined;
}

/**
 * APP_ENV (explicit) → VERCEL_ENV → Netlify CONTEXT. Undefined means a local machine (treated as not production).
 * Called without arguments it reads `process.env.APP_ENV` literally, so next.config.ts can inline the build's value:
 * Netlify only guarantees CONTEXT at build time, not inside the running functions.
 */
export function deployEnv(env?: Record<string, string | undefined>): DeployEnv | undefined {
  const appEnv = env ? env.APP_ENV : process.env.APP_ENV;
  const vercelEnv = env ? env.VERCEL_ENV : process.env.VERCEL_ENV;
  const context = env ? env.CONTEXT : process.env.CONTEXT;
  for (const v of [appEnv, vercelEnv]) if (v && KNOWN.has(v)) return v as DeployEnv;
  return fromNetlifyContext(context);
}

export const isProductionDeploy = (env?: Record<string, string | undefined>) => deployEnv(env) === "production";
