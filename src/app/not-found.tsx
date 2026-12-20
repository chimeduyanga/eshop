import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/shop/logo";
import { ShopChrome } from "@/components/shop/shop-chrome";

export const metadata: Metadata = { title: "Хуудас олдсонгүй" };

// Root boundary: catches unknown URLs and notFound() from any page without a closer not-found file.
// It renders inside the root layout only, so it brings the shop chrome (header, footer, cart) itself.
export default function NotFound() {
  return (
    <ShopChrome>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-4 py-24 text-center">
        <LogoMark className="size-16 text-caramel" />
        <p className="text-xs tracking-[0.25em] text-muted-foreground uppercase">404</p>
        <h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">Энэ өрөө хоосон байна</h1>
        <p className="text-muted-foreground">Таны хайсан хуудас олдсонгүй. Холбоос буруу эсвэл бараа зарагдаж дууссан байж магадгүй.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/products" className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            Дэлгүүр хэсэх
          </Link>
          <Link href="/" className="inline-flex h-11 items-center rounded-full border px-6 text-sm font-medium hover:bg-muted">
            Нүүр хуудас
          </Link>
        </div>
      </main>
    </ShopChrome>
  );
}
