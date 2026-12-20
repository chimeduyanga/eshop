import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { FilterForm } from "@/components/shop/filter-form";
import { ProductGrid } from "@/components/shop/product-card";
import { filtersToQuery, hasActiveFilters, SORTS, type Filters } from "@/lib/catalog";
import { cn, formatMnt } from "@/lib/utils";
import { getCategories, getFacets, listProducts } from "@/server/catalog";

type Props = {
  filters: Filters;
  /** Path the form and links point to: /products or /categories/<slug>. */
  basePath: string;
  /** On a category page the category is part of the path, not the query. */
  categoryInPath?: boolean;
};

const RATINGS = [4, 3];
const fieldset = "space-y-3 border-b pb-6";
const legend = "mb-3 text-xs font-medium tracking-[0.18em] text-muted-foreground uppercase";

export async function ProductListing({ filters: f, basePath, categoryInPath }: Props) {
  const [{ items, total, page, pages }, facets, categories] = await Promise.all([listProducts(f), getFacets(), getCategories()]);
  const q = (patch: Partial<Filters>) => `${basePath}${filtersToQuery({ ...f, page: 1, ...patch }, { omitCategory: categoryInPath })}`;

  const chips: { label: string; href: string }[] = [
    ...(f.q ? [{ label: `“${f.q}”`, href: q({ q: "" }) }] : []),
    ...(!categoryInPath && f.category
      ? [{ label: categories.find((c) => c.slug === f.category)?.name ?? f.category, href: q({ category: null }) }]
      : []),
    ...f.colors.map((c) => ({ label: c, href: q({ colors: f.colors.filter((x) => x !== c) }) })),
    ...f.sizes.map((s) => ({ label: `Размер ${s}`, href: q({ sizes: f.sizes.filter((x) => x !== s) }) })),
    ...(f.minPrice != null ? [{ label: `${formatMnt(f.minPrice)}-өөс`, href: q({ minPrice: null }) }] : []),
    ...(f.maxPrice != null ? [{ label: `${formatMnt(f.maxPrice)} хүртэл`, href: q({ maxPrice: null }) }] : []),
    ...(f.rating ? [{ label: `${f.rating}★ ба түүнээс дээш`, href: q({ rating: null }) }] : []),
    ...(f.inStock ? [{ label: "Нөөцтэй", href: q({ inStock: false }) }] : []),
  ];

  const sidebar = (
    <div className="space-y-6 text-sm">
      {!categoryInPath && (
        <fieldset className={fieldset}>
          <legend className={legend}>Ангилал</legend>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="radio" name="category" value="" defaultChecked={!f.category} className="accent-primary" />
            Бүгд
          </label>
          {categories.map((c) => (
            <label key={c.slug} className="flex cursor-pointer items-center gap-2.5">
              <input type="radio" name="category" value={c.slug} defaultChecked={f.category === c.slug} className="accent-primary" />
              {c.name}
              <span className="ml-auto text-xs text-muted-foreground">{c.productCount}</span>
            </label>
          ))}
        </fieldset>
      )}

      <fieldset className={fieldset}>
        <legend className={legend}>Үнэ (₮)</legend>
        <div className="flex items-center gap-2">
          <input
            type="number"
            name="min"
            inputMode="numeric"
            min={0}
            step={1000}
            placeholder={String(facets.minPrice)}
            defaultValue={f.minPrice ?? ""}
            aria-label="Доод үнэ"
            className="h-9 w-full min-w-0 rounded-lg border bg-card px-2.5"
          />
          <span className="text-muted-foreground">–</span>
          <input
            type="number"
            name="max"
            inputMode="numeric"
            min={0}
            step={1000}
            placeholder={String(facets.maxPrice)}
            defaultValue={f.maxPrice ?? ""}
            aria-label="Дээд үнэ"
            className="h-9 w-full min-w-0 rounded-lg border bg-card px-2.5"
          />
        </div>
        <button type="submit" className="h-8 w-full rounded-lg bg-secondary text-sm font-medium hover:bg-accent">
          Үнээр шүүх
        </button>
      </fieldset>

      {facets.colors.length > 0 && (
        <fieldset className={fieldset}>
          <legend className={legend}>Өнгө</legend>
          <div className="flex flex-wrap gap-2">
            {facets.colors.map((c) => (
              <label key={c.name} className="cursor-pointer">
                <input type="checkbox" name="color" value={c.name} defaultChecked={f.colors.includes(c.name)} className="peer sr-only" />
                <span className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
                  <span className="size-3 rounded-full border border-foreground/10" style={{ backgroundColor: c.hex }} />
                  {c.name}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {facets.sizes.length > 0 && (
        <fieldset className={fieldset}>
          <legend className={legend}>Размер</legend>
          <div className="flex flex-wrap gap-2">
            {facets.sizes.map((s) => (
              <label key={s} className="cursor-pointer">
                <input type="checkbox" name="size" value={s} defaultChecked={f.sizes.includes(s)} className="peer sr-only" />
                <span className="flex h-8 min-w-10 items-center justify-center rounded-lg border px-2.5 text-xs transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
                  {s}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className={fieldset}>
        <legend className={legend}>Үнэлгээ</legend>
        <label className="flex cursor-pointer items-center gap-2.5">
          <input type="radio" name="rating" value="" defaultChecked={!f.rating} className="accent-primary" />
          Бүгд
        </label>
        {RATINGS.map((r) => (
          <label key={r} className="flex cursor-pointer items-center gap-2.5">
            <input type="radio" name="rating" value={r} defaultChecked={f.rating === r} className="accent-primary" />
            {r}★ ба түүнээс дээш
          </label>
        ))}
      </fieldset>

      <label className="flex cursor-pointer items-center gap-2.5">
        <input type="checkbox" name="stock" value="1" defaultChecked={f.inStock} className="size-4 accent-primary" />
        Зөвхөн нөөцтэй бараа
      </label>
    </div>
  );

  return (
    // key: a new URL remounts the form, so uncontrolled inputs always show the URL's state (back/forward included).
    <FilterForm key={filtersToQuery(f)} action={basePath} className="grid gap-10 lg:grid-cols-[15rem_1fr]">
      {f.q && <input type="hidden" name="q" value={f.q} />}

      {/* Rendered once (a second copy would submit duplicate fields). On mobile an unnamed checkbox toggles it. */}
      <aside aria-label="Шүүлтүүр" className="rounded-2xl border bg-card p-4 lg:border-0 lg:bg-transparent lg:p-0">
        <input type="checkbox" id="filters-toggle" className="peer sr-only lg:hidden" />
        <label htmlFor="filters-toggle" className="flex cursor-pointer items-center gap-2 text-sm font-medium peer-focus-visible:underline lg:hidden">
          <SlidersHorizontalIcon className="size-4" /> Шүүлтүүр {chips.length > 0 && <span className="text-muted-foreground">({chips.length})</span>}
        </label>
        <div className="mt-5 hidden peer-checked:block lg:mt-0 lg:block">{sidebar}</div>
      </aside>

      <section aria-label="Бараанууд" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {total} бараа
          </p>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Эрэмбэ:</span>
            <select name="sort" defaultValue={f.sort} className="h-9 rounded-lg border bg-card px-2.5">
              {Object.entries(SORTS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {chips.length > 0 && (
          <ul className="flex flex-wrap items-center gap-2" aria-label="Идэвхтэй шүүлтүүр">
            {chips.map((c) => (
              <li key={c.href + c.label}>
                <Link href={c.href} scroll={false} className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs hover:bg-accent">
                  {c.label}
                  <XIcon className="size-3" aria-label="хасах" />
                </Link>
              </li>
            ))}
            {hasActiveFilters(f) && (
              <li>
                <Link href={basePath} scroll={false} className="px-2 text-xs underline underline-offset-4">
                  Бүгдийг арилгах
                </Link>
              </li>
            )}
          </ul>
        )}

        {items.length > 0 ? (
          <ProductGrid products={items} priorityCount={3} />
        ) : (
          <div className="rounded-2xl border border-dashed p-12 text-center">
            <p className="font-heading text-2xl">Тохирох бараа олдсонгүй</p>
            <p className="mt-2 text-sm text-muted-foreground">Шүүлтүүрээ багасгаад эсвэл өөр үгээр хайгаад үзээрэй.</p>
            <Link href={basePath} className="mt-6 inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm text-primary-foreground">
              Шүүлтүүрийг арилгах
            </Link>
          </div>
        )}

        {pages > 1 && (
          <nav aria-label="Хуудаслалт" className="flex items-center justify-center gap-1 pt-6">
            <PageLink href={q({ page: page - 1 })} disabled={page <= 1} label="Өмнөх хуудас">
              <ChevronLeftIcon className="size-4" />
            </PageLink>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <PageLink key={n} href={q({ page: n })} current={n === page} label={`${n}-р хуудас`}>
                {n}
              </PageLink>
            ))}
            <PageLink href={q({ page: page + 1 })} disabled={page >= pages} label="Дараагийн хуудас">
              <ChevronRightIcon className="size-4" />
            </PageLink>
          </nav>
        )}
      </section>
    </FilterForm>
  );
}

function PageLink({ href, current, disabled, label, children }: { href: string; current?: boolean; disabled?: boolean; label: string; children: React.ReactNode }) {
  const cls = cn(
    "inline-flex size-9 items-center justify-center rounded-full text-sm transition-colors",
    current ? "bg-primary text-primary-foreground" : "hover:bg-muted",
    disabled && "pointer-events-none opacity-40",
  );
  if (disabled) return <span className={cls} aria-hidden>{children}</span>;
  return (
    <Link href={href} aria-label={label} aria-current={current ? "page" : undefined} className={cls}>
      {children}
    </Link>
  );
}
