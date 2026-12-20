import "server-only";
import { and, asc, desc, eq, gte, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { categories, productMedia, products, productVariants, reviews } from "@/db/schema";
import { GIFTS_UNDER_MNT } from "@/lib/constants";
import { PAGE_SIZE, type Filters } from "@/lib/catalog";

// Every read here is the public catalog: only `active` products, cached for hours and tagged 'products'
// so the admin editor (phase 6) can invalidate it with revalidateTag('products').

/* ---------- Shared SQL fragments ---------- */

const minPrice = sql<number>`(select min(v.price_mnt) from product_variants v where v.product_id = "products"."id")`;
const compareAt = sql<number | null>`(select max(v.compare_at_mnt) from product_variants v where v.product_id = "products"."id")`;
const totalStock = sql<number>`(select coalesce(sum(v.stock), 0)::int from product_variants v where v.product_id = "products"."id")`;
const mediaAt = (offset: number) =>
  sql<string | null>`(select m.url from product_media m where m.product_id = "products"."id" and m.type = 'image' order by m.position offset ${sql.raw(String(offset))} limit 1)`;

const cardFields = {
  id: products.id,
  slug: products.slug,
  name: products.name,
  categoryName: categories.name,
  categorySlug: categories.slug,
  colors: products.colors,
  tags: products.tags,
  ratingAvg: products.ratingAvg,
  ratingCount: products.ratingCount,
  priceMnt: minPrice,
  compareAtMnt: compareAt,
  stock: totalStock,
  image: mediaAt(0),
  hoverImage: mediaAt(1),
};
export type ProductCard = Awaited<ReturnType<typeof listCards>>[number];

function listCards(where: SQL | undefined, orderBy: SQL[], limit: number, offset = 0) {
  return db
    .select(cardFields)
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.status, "active"), where))
    .orderBy(...orderBy)
    .limit(limit)
    .offset(offset);
}

/** Words of a query, letters/digits only (safe for to_tsquery), lowercased in JS: Cyrillic case folding must not depend on the DB locale. */
export function queryTokens(q: string) {
  return (q.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 8);
}
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Full-text (prefix, 'simple' config) on name/description/brand + trigram similarity on the name + category and color names. */
function searchCondition(q: string) {
  const tokens = queryTokens(q);
  if (tokens.length === 0) return undefined;
  const tsq = tokens.map((t) => `${t}:*`).join(" & ");
  const like = `%${likeEscape(tokens.join(" "))}%`;
  return or(
    sql`${products.searchTsv} @@ to_tsquery('simple', ${tsq})`,
    sql`word_similarity(${tokens.join(" ")}, lower(${products.name})) > 0.45`,
    sql`lower(${categories.name}) like ${like}`,
    sql`lower(${products.colors}::text) like ${like}`,
  );
}
function searchRank(q: string) {
  const tokens = queryTokens(q);
  const tsq = tokens.map((t) => `${t}:*`).join(" & ");
  return sql`ts_rank(${products.searchTsv}, to_tsquery('simple', ${tsq})) + word_similarity(${tokens.join(" ")}, lower(${products.name}))`;
}

/* ---------- Listing (/products, /categories/[slug]) ---------- */

export async function listProducts(f: Filters) {
  "use cache";
  cacheLife("hours");
  cacheTag("products");

  const conds: (SQL | undefined)[] = [];
  if (f.category) conds.push(eq(categories.slug, f.category));
  if (f.q) conds.push(searchCondition(f.q) ?? sql`false`);
  if (f.colors.length) {
    const list = sql.join(f.colors.map((c) => sql`${c}`), sql`, `);
    conds.push(sql`exists (select 1 from product_variants v where v.product_id = "products"."id" and v.color in (${list}))`);
  }
  if (f.sizes.length) {
    const list = sql.join(f.sizes.map((s) => sql`${s}`), sql`, `);
    conds.push(sql`exists (select 1 from product_variants v where v.product_id = "products"."id" and v.size in (${list}) and v.stock > 0)`);
  }
  if (f.minPrice != null) conds.push(gte(minPrice, f.minPrice));
  if (f.maxPrice != null) conds.push(lte(minPrice, f.maxPrice));
  if (f.rating) conds.push(gte(products.ratingAvg, f.rating));
  if (f.inStock) conds.push(sql`exists (select 1 from product_variants v where v.product_id = "products"."id" and v.stock > 0)`);
  const where = and(...conds);

  const order: Record<Filters["sort"], SQL[]> = {
    featured: f.q && queryTokens(f.q).length ? [sql`${searchRank(f.q)} desc`, asc(products.position)] : [asc(products.position)],
    newest: [desc(products.createdAt), asc(products.id)],
    "price-asc": [asc(minPrice), asc(products.id)],
    "price-desc": [desc(minPrice), asc(products.id)],
    rating: [desc(products.ratingAvg), desc(products.ratingCount), asc(products.id)],
  };

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.status, "active"), where));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(f.page, pages);
  const items = await listCards(where, order[f.sort], PAGE_SIZE, (page - 1) * PAGE_SIZE);
  return { items, total, page, pages };
}

/** Options the filter sidebar offers (from active products only). */
export async function getFacets() {
  "use cache";
  cacheLife("hours");
  cacheTag("products");

  const active = db.select({ id: products.id }).from(products).where(eq(products.status, "active"));
  const variants = await db
    .select({ color: productVariants.color, size: productVariants.size, price: productVariants.priceMnt })
    .from(productVariants)
    .where(inArray(productVariants.productId, active));
  const hexRows = await db.select({ colors: products.colors }).from(products).where(eq(products.status, "active"));
  const hex = new Map(hexRows.flatMap((r) => r.colors.map((c) => [c.name, c.hex] as const)));

  const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL"];
  const colors = [...new Set(variants.map((v) => v.color).filter((c): c is string => !!c))]
    .sort()
    .map((name) => ({ name, hex: hex.get(name) ?? "#ccc" }));
  const sizes = [...new Set(variants.map((v) => v.size).filter((s): s is string => !!s))].sort(
    (a, b) => (SIZE_ORDER.indexOf(a) + 1 || 99) - (SIZE_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b),
  );
  const prices = variants.map((v) => v.price);
  return { colors, sizes, minPrice: prices.length ? Math.min(...prices) : 0, maxPrice: prices.length ? Math.max(...prices) : 0 };
}

/* ---------- Categories & home ---------- */

export async function getCategories() {
  "use cache";
  cacheLife("hours");
  cacheTag("products");

  return db
    .select({
      id: categories.id,
      slug: categories.slug,
      name: categories.name,
      description: categories.description,
      imageUrl: categories.imageUrl,
      productCount: sql<number>`(select count(*)::int from products p where p.category_id = "categories"."id" and p.status = 'active')`,
    })
    .from(categories)
    .orderBy(asc(categories.position));
}

export async function getCategory(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  const all = await getCategories();
  return all.find((c) => c.slug === slug) ?? null;
}

export async function getFeaturedProducts(limit = 4) {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  return listCards(undefined, [desc(products.ratingAvg), asc(products.position)], limit);
}

/** "Gift Edit": the cheapest variant is under the gift threshold. */
export async function getGiftProducts(limit = 4) {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  return listCards(lte(minPrice, GIFTS_UNDER_MNT), [asc(minPrice)], limit);
}

/* ---------- Product page ---------- */

export async function getProductSlugs(limit = 50) {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  const rows = await db.select({ slug: products.slug }).from(products).where(eq(products.status, "active")).orderBy(asc(products.position)).limit(limit);
  return rows.map((r) => r.slug);
}

export async function getProduct(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("products");

  const [p] = await db
    .select({ product: products, category: { slug: categories.slug, name: categories.name } })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.slug, slug), eq(products.status, "active")))
    .limit(1);
  if (!p) return null;
  // The tsvector is internal search data: keep it out of the cache entry and the page payload.
  const product = { ...p.product, searchTsv: undefined };

  const [variants, media, recent, related] = await Promise.all([
    db
      .select({
        id: productVariants.id,
        sku: productVariants.sku,
        color: productVariants.color,
        size: productVariants.size,
        priceMnt: productVariants.priceMnt,
        compareAtMnt: productVariants.compareAtMnt,
        stock: productVariants.stock,
      })
      .from(productVariants)
      .where(eq(productVariants.productId, product.id))
      .orderBy(asc(productVariants.position)),
    db
      .select({ type: productMedia.type, url: productMedia.url, alt: productMedia.alt })
      .from(productMedia)
      .where(eq(productMedia.productId, product.id))
      .orderBy(asc(productMedia.position)),
    db
      .select({ id: reviews.id, authorName: reviews.authorName, rating: reviews.rating, title: reviews.title, body: reviews.body, createdAt: reviews.createdAt })
      .from(reviews)
      .where(eq(reviews.productId, product.id))
      .orderBy(desc(reviews.createdAt))
      .limit(6),
    listCards(
      ne(products.id, product.id),
      [sql`(${products.categoryId} = ${product.categoryId}) desc`, desc(products.ratingAvg), asc(products.position)],
      4,
    ),
  ]);
  const distribution = await db
    .select({ rating: reviews.rating, n: sql<number>`count(*)::int` })
    .from(reviews)
    .where(eq(reviews.productId, product.id))
    .groupBy(reviews.rating);

  return { product, category: p.category, variants, media, reviews: recent, distribution, related };
}
export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProduct>>>;

/** Cards for the given product ids, in the given order (wishlist). Inactive products drop out. */
export async function getProductCards(ids: number[]) {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  if (ids.length === 0) return [];
  const rows = await listCards(inArray(products.id, ids), [asc(products.id)], ids.length);
  return ids.flatMap((id) => rows.filter((r) => r.id === id));
}

/** Cards for the given slugs (visual search). Inactive products drop out. */
export async function getProductCardsBySlugs(slugs: string[]) {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  if (slugs.length === 0) return [];
  return listCards(inArray(products.slug, slugs), [asc(products.id)], slugs.length);
}

/** Side-by-side data for /compare (2–4 slugs). */
export async function getCompareProducts(slugs: string[]) {
  "use cache";
  cacheLife("hours");
  cacheTag("products");
  if (slugs.length === 0) return [];
  const cards = await listCards(inArray(products.slug, slugs), [asc(products.id)], slugs.length);
  const ids = cards.map((c) => c.id);
  const [details, variants] = await Promise.all([
    db.select({ id: products.id, specs: products.specs, highlights: products.highlights }).from(products).where(inArray(products.id, ids)),
    db
      .select({ productId: productVariants.productId, size: productVariants.size, stock: productVariants.stock })
      .from(productVariants)
      .where(inArray(productVariants.productId, ids))
      .orderBy(asc(productVariants.position)),
  ]);
  return slugs.flatMap((slug) => {
    const c = cards.find((x) => x.slug === slug);
    if (!c) return [];
    const d = details.find((x) => x.id === c.id)!;
    const vs = variants.filter((v) => v.productId === c.id);
    const sizes = [...new Set(vs.map((v) => v.size).filter((s): s is string => !!s))];
    return [{ ...c, specs: d.specs, highlights: d.highlights, sizes, inStockSizes: sizes.filter((s) => vs.some((v) => v.size === s && v.stock > 0)) }];
  });
}
export type CompareProduct = Awaited<ReturnType<typeof getCompareProducts>>[number];

/* ---------- Header search (live combobox) ---------- */

export async function searchSuggestions(q: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");

  const cond = searchCondition(q);
  if (!cond) return { products: [], categories: [] };
  const [items, cats] = await Promise.all([
    listCards(cond, [sql`${searchRank(q)} desc`, asc(products.position)], 6),
    db
      .select({ slug: categories.slug, name: categories.name })
      .from(categories)
      .where(sql`lower(${categories.name}) like ${`%${likeEscape(queryTokens(q).join(" "))}%`}`)
      .limit(3),
  ]);
  return {
    products: items.map((i) => ({ slug: i.slug, name: i.name, categoryName: i.categoryName, priceMnt: i.priceMnt, image: i.image })),
    categories: cats,
  };
}
