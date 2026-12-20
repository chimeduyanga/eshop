import { Suspense } from "react";
import type { Metadata } from "next";
import { CartContents } from "@/components/shop/cart-ui";
import { Eyebrow } from "@/components/shop/section-heading";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Сагс", robots: { index: false } };

export default function CartPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-10 space-y-3">
        <Eyebrow>Худалдан авалт</Eyebrow>
        <h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">Таны сагс</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
        <CartContents variant="page" />
      </Suspense>
    </main>
  );
}
