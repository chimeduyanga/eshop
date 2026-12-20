import { Suspense } from "react";
import type { Metadata } from "next";
import { ListingSkeleton } from "@/components/shop/listing-skeleton";
import { ProductListing } from "@/components/shop/product-listing";
import { Eyebrow } from "@/components/shop/section-heading";
import { parseFilters } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Бүх бараа",
  description: "Тавилга, гэрэлтүүлэг, керамик, нэхмэл, сүлжмэл хувцас, аксессуар — ангилал, үнэ, өнгө, размераар шүүнэ.",
};

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
      <div className="mb-10 space-y-3">
        <Eyebrow>Дэлгүүр</Eyebrow>
        <Suspense fallback={<h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">Бүх бараа</h1>}>
          <Title searchParams={searchParams} />
        </Suspense>
      </div>
      <Suspense fallback={<ListingSkeleton />}>
        <Listing searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Title({ searchParams }: Pick<PageProps<"/products">, "searchParams">) {
  const { q } = parseFilters(await searchParams);
  return <h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">{q ? `“${q}” хайлтын илэрц` : "Бүх бараа"}</h1>;
}

async function Listing({ searchParams }: Pick<PageProps<"/products">, "searchParams">) {
  return <ProductListing filters={parseFilters(await searchParams)} basePath="/products" />;
}
