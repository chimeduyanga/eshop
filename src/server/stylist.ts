import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { categories, orders, products } from "@/db/schema";
import type { ChatOrder } from "@/lib/ai";
import { ORDER_STATUS_LABELS } from "@/lib/order-state";
import { orderNumber } from "@/lib/utils";
import type { StylistProduct } from "@/server/stylist-core";

// The whole active catalog fits in the prompt (12 products now). Past ~100 products, swap this for a
// search_products tool over Postgres full-text instead of listing everything.

export async function getStylistCatalog(): Promise<StylistProduct[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  const rows = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      categoryName: categories.name,
      description: products.description,
      highlights: products.highlights,
      tags: products.tags,
      specs: products.specs,
      colors: products.colors,
      ratingAvg: products.ratingAvg,
      ratingCount: products.ratingCount,
      image: sql<string | null>`(select m.url from product_media m where m.product_id = "products"."id" and m.type = 'image' order by m.position limit 1)`,
      variants: sql<{ id: number; size: string | null; priceMnt: number; compareAtMnt: number | null; stock: number }[]>`(
        select coalesce(json_agg(json_build_object('id', v.id, 'size', v.size, 'priceMnt', v.price_mnt, 'compareAtMnt', v.compare_at_mnt, 'stock', v.stock) order by v.position), '[]')
        from product_variants v where v.product_id = "products"."id")`,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(products.status, "active"))
    .orderBy(asc(products.position));

  return rows.map(({ variants, colors, ...p }) => {
    const inStock = variants.filter((v) => v.stock > 0);
    const compareAt = variants.map((v) => v.compareAtMnt).filter((v): v is number => v !== null);
    return {
      ...p,
      colors: colors.map((c) => c.name),
      sizes: [...new Set(variants.map((v) => v.size).filter((s): s is string => !!s))],
      priceMnt: variants.length ? Math.min(...variants.map((v) => v.priceMnt)) : 0,
      compareAtMnt: compareAt.length ? Math.max(...compareAt) : null,
      stock: variants.reduce((n, v) => n + v.stock, 0),
      quickAddVariantId: variants.length === 1 && inStock.length === 1 ? inStock[0].id : null,
    };
  });
}

/** The shopper's 10 latest orders. */
export async function getStylistOrders(userId: string): Promise<ChatOrder[]> {
  const rows = await db
    .select({ id: orders.id, status: orders.status, carrier: orders.carrier, trackingNumber: orders.trackingNumber, totalMnt: orders.totalMnt })
    .from(orders)
    .where(eq(orders.userId, userId))
    .orderBy(desc(orders.createdAt))
    .limit(10);
  return rows.map((o) => ({ ...o, number: orderNumber(o.id), statusLabel: ORDER_STATUS_LABELS[o.status] }));
}
