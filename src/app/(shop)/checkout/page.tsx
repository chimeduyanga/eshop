import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingBagIcon } from "lucide-react";
import { CheckoutForm } from "@/components/shop/checkout-form";
import { Eyebrow } from "@/components/shop/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/server";
import { formatMnt, orderNumber } from "@/lib/utils";
import { currentCartId, getCartView } from "@/server/cart";
import { lastAddress, openPendingOrder } from "@/server/orders";

export const metadata: Metadata = { title: "Төлбөр төлөх", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-10 space-y-3">
        <Eyebrow>Худалдан авалт</Eyebrow>
        <h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">Захиалга баталгаажуулах</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Checkout />
      </Suspense>
    </main>
  );
}

async function Checkout() {
  const user = await requireUser("/checkout");
  const [cart, defaults, pendingOrder] = await Promise.all([currentCartId(user.id).then(getCartView), lastAddress(user.id), openPendingOrder(user.id)]);
  const lines = cart.lines.filter((l) => l.available);

  if (lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-16 text-center">
        <ShoppingBagIcon className="size-10 text-caramel" />
        <p className="font-heading text-2xl">Таны сагс хоосон байна</p>
        <Link href="/products" className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Дэлгүүр хэсэх
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {pendingOrder && (
        <p className="rounded-xl border border-caramel/40 bg-caramel/10 px-4 py-3 text-sm">
          Танд төлөгдөөгүй захиалга байна ({orderNumber(pendingOrder.id)}, {formatMnt(pendingOrder.totalMnt)}).{" "}
          <Link href={`/checkout/pay/${pendingOrder.id}`} className="font-medium underline underline-offset-4">
            Төлбөрөө үргэлжлүүлэх
          </Link>
        </p>
      )}
      {lines.some((l) => l.qty > l.stock) && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          Зарим барааны үлдэгдэл таны сонгосноос бага байна. <Link href="/cart" className="underline">Сагсаа шинэчилнэ үү.</Link>
        </p>
      )}
      <CheckoutForm lines={lines} subtotalMnt={cart.subtotalMnt} defaults={defaults} />
    </div>
  );
}
