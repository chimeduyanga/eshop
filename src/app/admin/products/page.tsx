import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { ProductsTable } from "@/components/admin/products-table";
import { ReindexButton } from "@/components/admin/reindex-button";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/server";
import { listAdminProducts } from "@/server/admin";

export const metadata: Metadata = { title: "Бараа" };

export default async function ProductsPage() {
  await requireAdmin();
  const products = await listAdminProducts();
  return (
    <>
      <PageHeader
        title="Бараа"
        description={`${products.length} бараа`}
        actions={
          <>
            <ReindexButton />
            <Link href="/admin/products/new" className={buttonVariants()}>
              <PlusIcon /> Шинэ бараа
            </Link>
          </>
        }
      />
      <div className="p-4 md:p-8">
        <ProductsTable products={products} />
      </div>
    </>
  );
}
