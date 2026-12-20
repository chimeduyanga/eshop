import { describe, expect, it } from "vitest";
import { filtersToQuery, parseFilters } from "@/lib/catalog";

describe("parseFilters", () => {
  it("parses every filter from repeated and comma-separated params", () => {
    const f = parseFilters({ q: "  ваар ", category: "Ceramics", color: ["Oat", "Charcoal,Oat"], size: "M", min: "100000", max: "500000", rating: "4", stock: "1", sort: "price-desc", page: "2" });
    expect(f).toEqual({
      q: "ваар",
      category: "ceramics",
      colors: ["Charcoal", "Oat"],
      sizes: ["M"],
      minPrice: 100000,
      maxPrice: 500000,
      rating: 4,
      inStock: true,
      sort: "price-desc",
      page: 2,
    });
  });

  it("drops invalid values instead of failing", () => {
    const f = parseFilters({ category: "../etc", min: "-5", max: "1e9", rating: "9", sort: "drop table", page: "0", stock: "yes" });
    expect(f).toMatchObject({ category: null, minPrice: null, maxPrice: null, rating: null, sort: "featured", page: 1, inStock: false });
  });

  it("swaps a reversed price range", () => {
    expect(parseFilters({ min: "500000", max: "100000" })).toMatchObject({ minPrice: 100000, maxPrice: 500000 });
  });

  it("uses the path's category on category pages", () => {
    expect(parseFilters({ category: "lighting" }, "knitwear").category).toBe("knitwear");
  });
});

describe("filtersToQuery", () => {
  it("round-trips: the query string restores the same filters", () => {
    const f = parseFilters({ q: "сүлжмэл", color: ["Oat", "Camel"], size: ["S", "M"], max: "350000", rating: "3", stock: "1", sort: "newest", page: "3" });
    const qs = filtersToQuery(f);
    expect(parseFilters(Object.fromEntries(groupParams(qs)))).toEqual(f);
  });

  it("omits defaults and the path category", () => {
    expect(filtersToQuery(parseFilters({}))).toBe("");
    expect(filtersToQuery(parseFilters({}, "living"), { omitCategory: true })).toBe("");
  });
});

/** URLSearchParams → the { key: string | string[] } shape Next passes as searchParams. */
function groupParams(qs: string) {
  const out = new Map<string, string | string[]>();
  for (const [k, v] of new URLSearchParams(qs)) {
    const prev = out.get(k);
    out.set(k, prev === undefined ? v : [...(Array.isArray(prev) ? prev : [prev]), v]);
  }
  return out;
}
