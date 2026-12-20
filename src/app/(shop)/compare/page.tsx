import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ScaleIcon } from "lucide-react";
import { CompareSummary } from "@/components/shop/compare-summary";
import { Price, ProductImage, Stars } from "@/components/shop/product-bits";
import { Eyebrow } from "@/components/shop/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { getCompareProducts, type CompareProduct } from "@/server/catalog";

export const metadata: Metadata = { title: "Бараа харьцуулах", robots: { index: false } };

const MAX = 4;

/** ?p=slug-a,slug-b (2–4 products): shareable, and the tray builds it from localStorage. */
function parseSlugs(raw: string | string[] | undefined) {
  const list = (Array.isArray(raw) ? raw.join(",") : (raw ?? "")).split(",").map((s) => s.trim().toLowerCase());
  return [...new Set(list.filter((s) => /^[a-z0-9-]{1,80}$/.test(s)))].slice(0, MAX);
}

export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
      <div className="mb-10 space-y-3">
        <Eyebrow>Харьцуулалт</Eyebrow>
        <h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">Бараа харьцуулах</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Compare searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Compare({ searchParams }: Pick<PageProps<"/compare">, "searchParams">) {
  const products = await getCompareProducts(parseSlugs((await searchParams).p));
  if (products.length < 2) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-16 text-center">
        <ScaleIcon className="size-10 text-caramel" />
        <p className="font-heading text-2xl">Харьцуулах бараа сонгоно уу</p>
        <p className="max-w-sm text-sm text-muted-foreground">Барааны зураг дээрх жингийн тэмдэг дээр дарж 2–4 бараа сонгоорой.</p>
        <Link href="/products" className="mt-2 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground">
          Бараа үзэх
        </Link>
      </div>
    );
  }

  const specKeys = [...new Set(products.flatMap((p) => p.specs.map(([k]) => k)))].filter((k) => k !== "Хүргэлт");
  const rows: { label: string; cell: (p: CompareProduct) => React.ReactNode }[] = [
    { label: "Үнэ", cell: (p) => <Price priceMnt={p.priceMnt} compareAtMnt={p.compareAtMnt} /> },
    { label: "Үнэлгээ", cell: (p) => (p.ratingCount ? <Stars value={p.ratingAvg} count={p.ratingCount} /> : "—") },
    { label: "Ангилал", cell: (p) => p.categoryName },
    { label: "Өнгө", cell: (p) => (p.colors.length ? p.colors.map((c) => c.name).join(", ") : "—") },
    {
      label: "Размер",
      cell: (p) =>
        p.sizes.length
          ? p.sizes.map((s) => (
              <span key={s} className={p.inStockSizes.includes(s) ? "mr-1.5" : "mr-1.5 text-muted-foreground line-through"}>
                {s}
              </span>
            ))
          : "Нэг размер",
    },
    { label: "Нөөц", cell: (p) => (p.stock === 0 ? "Дууссан" : p.stock <= 5 ? `${p.stock} үлдсэн` : "Байгаа") },
    ...specKeys.map((k) => ({ label: k, cell: (p: CompareProduct) => p.specs.find(([key]) => key === k)?.[1] ?? "—" })),
  ];

  return (
    <div className="space-y-10">
      <CompareSummary
        products={products.map((p) => ({ name: p.name, priceMnt: p.priceMnt, ratingAvg: p.ratingAvg, ratingCount: p.ratingCount, stock: p.stock, categoryName: p.categoryName, highlights: p.highlights }))}
      />
      <div className="overflow-x-auto rounded-2xl border bg-card">
        <table className="w-full min-w-[40rem] table-fixed text-sm">
          <caption className="sr-only">Сонгосон барааны үзүүлэлтүүд</caption>
          <thead>
            <tr>
              <th scope="col" className="w-36 p-4 text-left align-bottom text-xs font-normal tracking-[0.15em] text-muted-foreground uppercase">
                Бараа
              </th>
              {products.map((p) => (
                <th key={p.id} scope="col" className="p-4 text-left align-top font-normal">
                  <Link href={`/products/${p.slug}`} className="group block space-y-3">
                    <span className="relative block aspect-4/5 overflow-hidden rounded-xl bg-muted">
                      <ProductImage src={p.image} alt={p.name} sizes="20vw" />
                    </span>
                    <span className="block font-heading text-lg leading-snug group-hover:underline">{p.name}</span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y border-t">
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="p-4 text-left align-top text-xs font-normal text-muted-foreground">
                  {r.label}
                </th>
                {products.map((p) => (
                  <td key={p.id} className="p-4 align-top">
                    {r.cell(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
