// Catalog filters live entirely in the URL (phase 3 acceptance: a filtered URL restores the same results).
// Shared by server (parsing) and client (building links); no server-only imports here.

export const PAGE_SIZE = 9;

export const SORTS = {
  featured: "Онцлох",
  newest: "Шинэ нь эхэндээ",
  "price-asc": "Үнэ: багаас их",
  "price-desc": "Үнэ: ихээс бага",
  rating: "Үнэлгээгээр",
} as const;
export type Sort = keyof typeof SORTS;

export type Filters = {
  q: string;
  category: string | null;
  colors: string[];
  sizes: string[];
  minPrice: number | null;
  maxPrice: number | null;
  rating: number | null;
  inStock: boolean;
  sort: Sort;
  page: number;
};

type RawParams = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v : v ? [v] : [])
    .flatMap((s) => s.split(","))
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean);
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const int = (v: string | string[] | undefined, min: number, max: number) => {
  const s = first(v);
  if (!s || !/^\d{1,12}$/.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= max ? n : null;
};

/** Untrusted search params → normalized filters. Anything invalid is dropped, never an error. */
export function parseFilters(params: RawParams, fixedCategory?: string): Filters {
  const sort = first(params.sort);
  let minPrice = int(params.min, 0, 100_000_000);
  let maxPrice = int(params.max, 0, 100_000_000);
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];
  const category = fixedCategory ?? first(params.category)?.trim().toLowerCase();
  return {
    q: (first(params.q) ?? "").trim().slice(0, 80),
    category: category && /^[a-z0-9-]{1,60}$/.test(category) ? category : null,
    colors: [...new Set(list(params.color))].sort(),
    sizes: [...new Set(list(params.size))].sort(),
    minPrice,
    maxPrice,
    rating: int(params.rating, 1, 5),
    inStock: first(params.stock) === "1",
    sort: sort && sort in SORTS ? (sort as Sort) : "featured",
    page: int(params.page, 1, 1000) ?? 1,
  };
}

/** Filters → query string (stable key order; defaults omitted). `category` is left out on category pages. */
export function filtersToQuery(f: Partial<Filters>, opts: { omitCategory?: boolean } = {}) {
  const sp = new URLSearchParams();
  if (f.q) sp.set("q", f.q);
  if (f.category && !opts.omitCategory) sp.set("category", f.category);
  for (const c of f.colors ?? []) sp.append("color", c);
  for (const s of f.sizes ?? []) sp.append("size", s);
  if (f.minPrice != null) sp.set("min", String(f.minPrice));
  if (f.maxPrice != null) sp.set("max", String(f.maxPrice));
  if (f.rating) sp.set("rating", String(f.rating));
  if (f.inStock) sp.set("stock", "1");
  if (f.sort && f.sort !== "featured") sp.set("sort", f.sort);
  if (f.page && f.page > 1) sp.set("page", String(f.page));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const hasActiveFilters = (f: Filters) =>
  Boolean(f.q || f.colors.length || f.sizes.length || f.minPrice != null || f.maxPrice != null || f.rating || f.inStock);
