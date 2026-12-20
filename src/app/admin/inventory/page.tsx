import { Suspense } from "react";
import type { Metadata } from "next";
import { InventoryTable } from "@/components/admin/inventory-table";
import { PageHeader } from "@/components/admin/page-header";
import { ListSkeleton } from "@/components/admin/skeletons";
import { requireAdmin } from "@/lib/auth/server";
import { listInventory } from "@/server/admin";

export const metadata: Metadata = { title: "Нөөц" };

export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  await requireAdmin();
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Inventory searchParams={searchParams} />
    </Suspense>
  );
}

async function Inventory({ searchParams }: Pick<PageProps<"/admin/inventory">, "searchParams">) {
  const [{ low }, rows] = await Promise.all([searchParams, listInventory()]);
  return (
    <>
      <PageHeader title="Нөөц" description="Тоог засаад гарахад (blur) шууд хадгалагдана." />
      <div className="p-4 md:p-8">
        <InventoryTable rows={rows} lowOnlyDefault={low === "1"} />
      </div>
    </>
  );
}
