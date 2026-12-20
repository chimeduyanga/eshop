import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { HeartIcon } from "lucide-react";
import { ListingSkeleton } from "@/components/shop/listing-skeleton";
import { ProductGrid } from "@/components/shop/product-card";
import { Eyebrow } from "@/components/shop/section-heading";
import { requireUser } from "@/lib/auth/server";
import { wishlistProductIds } from "@/server/cart";
import { getProductCards } from "@/server/catalog";

export const metadata: Metadata = { title: "Хадгалсан бараа", robots: { index: false } };

export default function WishlistPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
      <div className="mb-10 space-y-3">
        <Eyebrow>Миний бүртгэл</Eyebrow>
        <h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">Хадгалсан бараа</h1>
      </div>
      <Suspense fallback={<ListingSkeleton />}>
        <Wishlist />
      </Suspense>
    </main>
  );
}

async function Wishlist() {
  const user = await requireUser("/wishlist");
  const products = await getProductCards(await wishlistProductIds(user.id));
  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-16 text-center">
        <HeartIcon className="size-10 text-caramel" />
        <p className="font-heading text-2xl">Хадгалсан бараа алга</p>
        <p className="max-w-sm text-sm text-muted-foreground">Барааны зураг дээрх зүрхэн дээр дарж дараа харахаар хадгалаарай.</p>
        <Link href="/products" className="mt-2 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground">
          Дэлгүүр хэсэх
        </Link>
      </div>
    );
  }
  return <ProductGrid products={products} />;
}
