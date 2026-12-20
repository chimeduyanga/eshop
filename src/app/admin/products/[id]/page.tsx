import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRightIcon } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { ProductEditor } from "@/components/admin/product-editor";
import { DetailSkeleton } from "@/components/admin/skeletons";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/server";
import { getProductForEdit, listCategories } from "@/server/admin";
import { parseOrderId } from "@/server/orders";

export const metadata: Metadata = { title: "Бараа засах" };

export default async function EditProductPage({ params }: PageProps<"/admin/products/[id]">) {
  await requireAdmin();
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Editor params={params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: Promise<{ id: string }> }) {
  const id = parseOrderId((await params).id); // same positive-int parsing as order ids
  const [product, categories] = await Promise.all([id ? getProductForEdit(id) : null, listCategories()]);
  if (!product) notFound();
  return (
    <>
      <PageHeader
        title={product.name}
        back={{ href: "/admin/products", label: "Бараа" }}
        actions={
          product.status === "active" && (
            <Link href={`/products/${product.slug}`} target="_blank" className={buttonVariants({ variant: "outline" })}>
              Дэлгүүрт харах <ArrowUpRightIcon />
            </Link>
          )
        }
      />
      {/* key: a save that changes the server data remounts the form with fresh ids for new variants */}
      <ProductEditor key={product.updatedAt.toISOString()} product={product} categories={categories} />
    </>
  );
}
