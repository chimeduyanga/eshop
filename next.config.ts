import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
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
