import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { LEGAL_SLUGS, LEGAL_UPDATED } from "@/lib/legal";
import { getCategories, getProductSlugs } from "@/server/catalog";

const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  const [categories, slugs] = await Promise.all([getCategories(), getProductSlugs(5000)]);
  return [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/products`, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: `${base}/categories/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...slugs.map((s) => ({ url: `${base}/products/${s}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...LEGAL_SLUGS.map((s) => ({ url: `${base}/legal/${s}`, lastModified: LEGAL_UPDATED, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
