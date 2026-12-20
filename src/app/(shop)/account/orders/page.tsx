import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { OrderCard } from "@/components/account/order-bits";
import { SectionHeading } from "@/components/shop/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/server";
import { listOrdersForUser } from "@/server/orders";

export const metadata: Metadata = { title: "Миний захиалгууд" };

export default function OrdersPage() {
  return (
    <div className="space-y-8">
      <SectionHeading as="h1" eyebrow="Миний бүртгэл" title="Захиалгууд" />
      <Suspense fallback={<Skeleton className="h-28 rounded-2xl" />}>
        <Orders />
      </Suspense>
    </div>
  );
}

async function Orders() {
  const user = await requireUser("/account/orders");
  const orders = await listOrdersForUser(user.id, 100);
  if (!orders.length)
    return (
      <p className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">
        Одоогоор захиалга алга.{" "}
        <Link href="/products" className="font-medium text-foreground underline underline-offset-4">
          Дэлгүүр үзэх
        </Link>
      </p>
    );
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{orders.length} захиалга, шинэ нь эхэндээ.</p>
      {orders.map((o) => (
        <OrderCard key={o.id} order={o} />
      ))}
    </div>
  );
}
