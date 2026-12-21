import type { NextConfig } from "next";
import { fromNetlifyContext } from "./src/lib/deploy-env";

// Netlify sets CONTEXT (production / deploy-preview / branch-deploy) during the build only. Bake it in as APP_ENV so
// deployEnv() knows at run time that this is production (no mock payments, no seeding, previews noindexed).
// An APP_ENV set in the Netlify UI wins.
const netlifyEnv = process.env.APP_ENV ? undefined : fromNetlifyContext(process.env.CONTEXT);

const nextConfig: NextConfig = {
  cacheComponents: true,
  env: netlifyEnv ? { APP_ENV: netlifyEnv } : {},
  partialPrefetching: true,
  // The Verify.MN callback signature covers the path+query exactly as sent. Route handlers only ever see a
  // re-serialized query (": " → "%3A", "%20" → "+"), so proxy.ts must read the original URL and pass it on.
  // Verified by tests/e2e/checkout.spec.ts (R9).
  skipProxyUrlNormalize: true,
  // Product images uploaded from the admin editor are served by ImageKit.
  images: { remotePatterns: [new URL("https://ik.imagekit.io/**")] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
