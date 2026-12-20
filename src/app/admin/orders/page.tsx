import type { Metadata } from "next";
import { DownloadIcon } from "lucide-react";
import { OrdersTable } from "@/components/admin/orders-table";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireAdmin } from "@/lib/auth/server";
import { TIME_ZONE } from "@/lib/constants";
import { listAdminOrders } from "@/server/admin";

export const metadata: Metadata = { title: "Захиалга" };

const ubDay = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE }).format(d);

export default async function OrdersPage() {
  await requireAdmin();
  const orders = await listAdminOrders();
  const today = new Date();
  const monthAgo = new Date(today.getTime() - 30 * 864e5);
  return (
    <>
      <PageHeader
        title="Захиалга"
        description={`${orders.length} захиалга`}
        actions={
          // Plain GET form: works without JS, the browser downloads the CSV.
          <form action="/api/admin/export" method="get" className="flex flex-wrap items-center gap-2" aria-label="CSV экспорт">
            <Input type="date" name="from" defaultValue={ubDay(monthAgo)} required aria-label="Эхлэх огноо" className="w-38" />
            <span className="text-muted-foreground">—</span>
            <Input type="date" name="to" defaultValue={ubDay(today)} required aria-label="Дуусах огноо" className="w-38" />
            <Button type="submit" variant="outline">
              <DownloadIcon /> CSV
            </Button>
          </form>
        }
      />
      <div className="grid gap-2 p-4 md:p-8">
        <OrdersTable orders={orders} />
        <p className="text-xs text-muted-foreground">CSV дахь QPay шимтгэл нь тооцоолсон дүн: ceil(нийт × 1%) + 50₮. Бодит шимтгэлийг банкны хуулгаас шалгана уу.</p>
      </div>
    </>
  );
}
