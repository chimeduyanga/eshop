import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingSkeleton } from "@/components/shop/listing-skeleton";
import { ProductListing } from "@/components/shop/product-listing";
import { Eyebrow } from "@/components/shop/section-heading";
import { parseFilters } from "@/lib/catalog";
import { getCategories, getCategory } from "@/server/catalog";

export async function generateStaticParams() {
  return (await getCategories()).map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const category = await getCategory((await params).slug);
  return category ? { title: category.name, description: category.description } : {};
}

export default function CategoryPage({ params, searchParams }: PageProps<"/categories/[slug]">) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
      <Suspense fallback={<ListingSkeleton />}>
        <Category params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Category({ params, searchParams }: Pick<PageProps<"/categories/[slug]">, "params" | "searchParams">) {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();
  const filters = parseFilters(await searchParams, category.slug);
  return (
    <>
      <div className="mb-10 max-w-2xl space-y-3">
        <Eyebrow>Ангилал</Eyebrow>
        <h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">{category.name}</h1>
        <p className="text-muted-foreground">{category.description}</p>
      </div>
      <ProductListing filters={filters} basePath={`/categories/${category.slug}`} categoryInPath />
    </>
  );
}
