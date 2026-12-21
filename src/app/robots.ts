import type { MetadataRoute } from "next";
import { deployEnv } from "@/lib/deploy-env";

const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  // Preview deployments must never be indexed (they share the catalogue with production).
  const env = deployEnv();
  if (env && env !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/account", "/auth", "/cart", "/checkout", "/wishlist", "/compare", "/search", "/api"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
