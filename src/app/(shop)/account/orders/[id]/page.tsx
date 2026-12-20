import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, LifeBuoyIcon } from "lucide-react";
import { ReviewDialog } from "@/components/account/account-forms";
import { AddressLines, OrderStatusPill, OrderTimeline } from "@/components/account/order-bits";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { requireUser } from "@/lib/auth/server";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/constants";
import { cn, formatDate, formatMnt, orderNumber } from "@/lib/utils";
import { getOrderForUser, parseOrderId } from "@/server/orders";
import { myReview, reviewableProductIds } from "@/server/reviews";

// Static on purpose: the title is sent before the ownership check, so it must not echo the order number.
export const metadata: Metadata = { title: "Захиалга" };

const card = "rounded-2xl border bg-card p-5 sm:p-6";
const cardTitle = "font-heading text-xl font-medium";

export default function OrderPage({ params }: PageProps<"/account/orders/[id]">) {
  return (
    <div className="space-y-4">
      <Link href="/account/orders" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" />
        Бүх захиалга
      </Link>
      {/* params is URL data: read inside Suspense so the shell is shared across orders. */}
      <Suspense fallback={<OrderSkeleton />}>
        <Order params={params} />
      </Suspense>
    </div>
  );
}

function OrderSkeleton() {
  return (
    <div className="space-y-8" aria-busy aria-label="Ачаалж байна">
      <Skeleton className="h-10 w-48" />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}

async function Order({ params }: { params: PageProps<"/account/orders/[id]">["params"] }) {
  const { id } = await params;
  const user = await requireUser(`/account/orders/${encodeURIComponent(id)}`);
  const orderId = parseOrderId(id);
  const order = orderId ? await getOrderForUser(orderId, user.id) : null;
  if (!order) notFound(); // someone else's order looks exactly like a missing one

  // "Сэтгэгдэл бичих" only for products this user may review (delivered, not refunded in full).
  const productIds = [...new Set(order.items.flatMap((it) => (it.productId && it.productActive ? [it.productId] : [])))];
  const reviewable = order.events.some((e) => e.status === "delivered") ? await reviewableProductIds(db, user.id, productIds) : new Set<number>();
  const existing = new Map(await Promise.all([...reviewable].map(async (pid) => [pid, await myReview(db, user.id, pid)] as const)));
  const remaining = order.totalMnt - order.refundedMnt;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-medium tracking-tight md:text-4xl">{orderNumber(order.id)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{formatDate(order.createdAt)}-нд захиалсан</p>
        </div>
        <OrderStatusPill status={order.status} />
      </div>

      {order.status === "pending" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-600/30 bg-amber-50 p-4 text-sm text-amber-900">
          <p>Төлбөр хүлээгдэж байна. Хугацаа дуусвал захиалга автоматаар цуцлагдана.</p>
          <Link href={`/checkout/pay/${order.id}`} className={cn(buttonVariants(), "rounded-full px-5")}>
            Төлбөр үргэлжлүүлэх
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
        <div className="space-y-6">
          <section className={card} aria-labelledby="items-title">
            <h2 id="items-title" className={cardTitle}>
              Бараа
            </h2>
            <ul className="mt-5 divide-y">
              {order.items.map((it) => {
                const href = it.slug && it.productActive ? `/products/${it.slug}` : null;
                return (
                  <li key={it.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                    {/* eslint-disable-next-line @next/next/no-img-element -- order snapshot image, any host */}
                    <img src={it.imageUrl} alt="" width={80} height={80} className="size-20 shrink-0 rounded-xl bg-muted object-cover" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
                      <div className="min-w-0">
                        {href ? (
                          <Link href={href} className="font-medium hover:underline">
                            {it.name}
                          </Link>
                        ) : (
                          <p className="font-medium">{it.name}</p>
                        )}
                        <p className="text-sm text-muted-foreground">{[it.options, `${it.qty} ширхэг`].filter(Boolean).join(" · ")}</p>
                        {it.productId && reviewable.has(it.productId) && (
                          <div className="mt-3">
                            <ReviewDialog product={{ id: it.productId, name: it.name, image: it.imageUrl }} existing={existing.get(it.productId) ?? null} />
                          </div>
                        )}
                      </div>
                      <span className="text-sm font-medium tabular-nums sm:text-base">{formatMnt(it.unitPriceMnt * it.qty)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className={card} aria-labelledby="summary-title">
            <h2 id="summary-title" className={cardTitle}>
              Төлбөр
            </h2>
            <dl className="mt-5 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Барааны дүн</dt>
                <dd className="tabular-nums">{formatMnt(order.subtotalMnt)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Хүргэлт</dt>
                <dd className="tabular-nums">{order.shippingMnt ? formatMnt(order.shippingMnt) : "Үнэгүй"}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t pt-3 text-base font-medium">
                <dt>Нийт</dt>
                <dd className="tabular-nums">{formatMnt(order.totalMnt)}</dd>
              </div>
              <div className="flex justify-between gap-4 text-xs text-muted-foreground">
                <dt>Үүнд НӨАТ</dt>
                <dd className="tabular-nums">{formatMnt(order.taxMnt)}</dd>
              </div>
              {order.refundedMnt > 0 && (
                <>
                  <div className="flex justify-between gap-4 text-destructive">
                    <dt>Буцаасан</dt>
                    <dd className="tabular-nums">−{formatMnt(order.refundedMnt)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 font-medium">
                    <dt>Цэвэр төлсөн</dt>
                    <dd className="tabular-nums">{formatMnt(remaining)}</dd>
                  </div>
                </>
              )}
            </dl>
            <p className="mt-4 border-t pt-4 text-xs text-muted-foreground">QPay-аар төлсөн. И-баримтыг төлбөр баталгаажсаны дараа олгоно.</p>
          </section>
        </div>

        <div className="space-y-6">
          <section className={card} aria-labelledby="status-title">
            <h2 id="status-title" className={cardTitle}>
              Явц
            </h2>
            <div className="mt-5">
              <OrderTimeline order={order} />
            </div>
          </section>
          {order.shippingAddress && (
            <section className={card} aria-labelledby="ship-title">
              <h2 id="ship-title" className={cardTitle}>
                Хүргэх хаяг
              </h2>
              <p className="mt-4 text-sm font-medium">
                {order.shippingAddress.name} · {order.shippingAddress.phone}
              </p>
              <AddressLines address={order.shippingAddress} />
              <p className="mt-2 text-xs text-muted-foreground">{order.shippingMethod === "express" ? "Шуурхай хүргэлт" : "Стандарт хүргэлт"}</p>
            </section>
          )}
          <section className="rounded-2xl bg-secondary p-5 sm:p-6" aria-labelledby="help-title">
            <div className="flex items-center gap-2">
              <LifeBuoyIcon className="size-4 text-caramel" />
              <h2 id="help-title" className="font-medium">
                Тусламж хэрэгтэй юу?
              </h2>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Захиалга, буцаалтын талаар{" "}
              <a href={`mailto:${SUPPORT_EMAIL}?subject=${orderNumber(order.id)}`} className="font-medium text-foreground underline underline-offset-4">
                {SUPPORT_EMAIL}
              </a>{" "}
              хаягаар эсвэл {SUPPORT_PHONE} дугаараар холбогдоно уу. Захиалгын дугаар {orderNumber(order.id)}-г дурдаарай.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
