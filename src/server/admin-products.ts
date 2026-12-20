import "server-only";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { categories, productMedia, products, productVariants } from "@/db/schema";
import type { AppDb } from "@/db/types";
import { productInput, type ProductInput } from "@/lib/admin-product";

// Product save (Implementation Plan phase 6.2): one transaction for product, variants and media.
// The caller (a server action) checks the admin role and invalidates the catalog cache.

const NEUTRAL_HEX = "#d6cfc4";

export type SaveResult = { ok: true; id: number } | { ok: false; error: string; path?: (string | number)[] };

class UserError extends Error {}

export async function saveProductCore(db: AppDb, raw: ProductInput): Promise<SaveResult> {
  const parsed = productInput.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue.message, path: issue.path as (string | number)[] };
  }
  const p = parsed.data;

  try {
    const id = await db.transaction(async (tx) => {
      const [cat] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.id, p.categoryId));
      if (!cat) throw new UserError("Ангилал олдсонгүй");
      const existing = p.id ? (await tx.select({ colors: products.colors }).from(products).where(eq(products.id, p.id)).for("update"))[0] : undefined;
      if (p.id && !existing) throw new UserError("Энэ бараа устгагдсан байна");

      // Keep swatch hex/images of colors that remain; new color names get a neutral swatch until edited.
      const colors = [...new Set(p.variants.map((v) => v.color).filter(Boolean))].map((name) => existing?.colors.find((c) => c.name === name) ?? { name, hex: NEUTRAL_HEX });
      const values = {
        slug: p.slug,
        name: p.name,
        description: p.description,
        highlights: p.highlights,
        categoryId: p.categoryId,
        brand: p.brand,
        tags: p.tags,
        specs: p.specs,
        colors,
        status: p.status,
        seoTitle: p.seoTitle || null,
        seoDescription: p.seoDescription || null,
        updatedAt: sql`now()`,
      };
      const id = p.id
        ? (await tx.update(products).set(values).where(eq(products.id, p.id)).returning({ id: products.id }))[0].id
        : (await tx.insert(products).values(values).returning({ id: products.id }))[0].id;

      // Variants: removed rows go (cart lines cascade; orders keep their snapshot), the rest update, new ones insert.
      // Variant ids from the client must belong to this product.
      const keep = p.variants.flatMap((v) => (v.id ? [v.id] : []));
      await tx.delete(productVariants).where(and(eq(productVariants.productId, id), keep.length ? notInArray(productVariants.id, keep) : undefined));
      // Clear SKUs first, so swapping two SKUs within the product doesn't trip the unique index mid-way.
      if (keep.length) await tx.update(productVariants).set({ sku: sql`'tmp-' || ${productVariants.id}` }).where(eq(productVariants.productId, id));
      for (const [position, v] of p.variants.entries()) {
        const row = {
          sku: v.sku.toUpperCase(),
          color: v.color || null,
          size: v.size || null,
          priceMnt: v.priceMnt,
          compareAtMnt: v.compareAtMnt || null,
          stock: v.stock,
          lowStockThreshold: v.lowStockThreshold,
          position,
        };
        if (v.id) {
          const done = await tx
            .update(productVariants)
            .set(row)
            .where(and(eq(productVariants.id, v.id), eq(productVariants.productId, id)))
            .returning({ id: productVariants.id });
          if (!done.length) throw new UserError("Хувилбар энэ бараанд хамаарахгүй байна");
        } else {
          await tx.insert(productVariants).values({ ...row, productId: id });
        }
      }

      await tx.delete(productMedia).where(eq(productMedia.productId, id));
      const media = [
        ...p.images.map((url, position) => ({ productId: id, url, alt: p.name, position })),
        ...(p.video ? [{ productId: id, url: p.video, alt: p.name, type: "video" as const, position: 0 }] : []),
      ];
      if (media.length) await tx.insert(productMedia).values(media);
      return id;
    });
    return { ok: true, id };
  } catch (err) {
    if (err instanceof UserError) return { ok: false, error: err.message };
    const e = err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
    const code = e.code ?? e.cause?.code;
    const constraint = e.constraint ?? e.cause?.constraint ?? "";
    if (code === "23505") {
      return constraint.includes("sku")
        ? { ok: false, error: "Энэ SKU өөр бараанд ашиглагдаж байна", path: ["variants"] }
        : constraint.includes("color_size")
          ? { ok: false, error: "Ижил өнгө, размертай хоёр хувилбар байна", path: ["variants"] }
          : { ok: false, error: "Энэ slug өөр бараанд ашиглагдаж байна", path: ["slug"] };
    }
    throw err;
  }
}
