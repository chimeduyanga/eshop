import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2Icon, ClockIcon } from "lucide-react";
import { ProductImage } from "@/components/shop/product-bits";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/server";
import { SHIPPING_OPTIONS } from "@/lib/constants";
import { formatMnt, orderNumber } from "@/lib/utils";
import { getOrderForUser, parseOrderId } from "@/server/orders";

export const metadata: Metadata = { title: "Захиалга баталгаажлаа", robots: { index: false } };

// Reads only our database: a visit to this URL proves nothing about payment. Only markPaid (callback, poll or cron,
// each confirmed with Verify.MN) can turn the order into `paid`.
export default function SuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Success searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Success({ searchParams }: { searchParams: PageProps<"/checkout/success">["searchParams"] }) {
  const raw = String((await searchParams).order ?? "");
  const user = await requireUser(`/checkout/success?order=${encodeURIComponent(raw)}`);
  const id = parseOrderId(raw);
  const order = id ? await getOrderForUser(id, user.id) : null;
  if (!order) notFound();

  if (order.status === "pending" || order.status === "cancelled") {
    return (
      <div className="space-y-5 text-center">
        <ClockIcon className="mx-auto size-12 text-caramel" />
        <h1 className="font-heading text-4xl font-medium tracking-tight">Төлбөр баталгаажаагүй байна</h1>
        <p className="text-muted-foreground">{orderNumber(order.id)}-ийн төлбөр манайд хараахан ирээгүй байна.</p>
        <Link
          href={order.status === "pending" ? `/checkout/pay/${order.id}` : `/checkout/cancel?order=${order.id}`}
          className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          {order.status === "pending" ? "Төлбөрийн хуудас руу буцах" : "Дэлгэрэнгүй"}
        </Link>
      </div>
    );
  }

  const a = order.shippingAddress;
  return (
    <div className="space-y-10">
      <div className="space-y-3 text-center">
        <CheckCircle2Icon className="mx-auto size-12 text-caramel" />
        <h1 className="font-heading text-4xl font-medium tracking-tight">Баярлалаа!</h1>
        <p className="text-muted-foreground">
          <strong className="text-foreground">{orderNumber(order.id)}</strong> захиалгын төлбөр амжилттай төлөгдлөө.
        </p>
      </div>

      <section className="rounded-2xl border bg-card p-6">
        <h2 className="sr-only">Захиалсан бараа</h2>
        <ul className="divide-y">
          {order.items.map((it) => (
            <li key={it.id} className="flex items-center gap-4 py-3 text-sm">
              <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                <ProductImage src={it.imageUrl} alt="" sizes="56px" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block">{it.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {it.options ? `${it.options} · ` : ""}
                  {it.qty} ширхэг
                </span>
              </span>
              <span className="tabular-nums">{formatMnt(it.unitPriceMnt * it.qty)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1.5 border-t pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Хүргэлт</dt>
            <dd>{order.shippingMnt === 0 ? "Үнэгүй" : formatMnt(order.shippingMnt)}</dd>
          </div>
          <div className="flex justify-between text-base font-semibold">
            <dt>Нийт төлсөн</dt>
            <dd className="tabular-nums">{formatMnt(order.totalMnt)}</dd>
          </div>
          <p className="text-xs text-muted-foreground">НӨАТ {formatMnt(order.taxMnt)} багтсан</p>
        </dl>
      </section>

      {a && (
        <section className="rounded-2xl border bg-card p-6 text-sm">
          <h2 className="mb-2 font-heading text-xl">Хүргэлт</h2>
          <p>{SHIPPING_OPTIONS[order.shippingMethod].label}</p>
          <p className="mt-2 text-muted-foreground">
            {a.name}, {a.phone}
            <br />
            {a.city}, {a.district}, {a.khoroo}, {a.line1}
          </p>
        </section>
      )}

      <div className="flex flex-wrap justify-center gap-3">
        <Link href={`/account/orders/${order.id}`} className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Захиалгаа харах
        </Link>
        <Link href="/products" className="inline-flex h-11 items-center rounded-full border px-6 text-sm font-medium hover:bg-muted">
          Дэлгүүр хэсэх
        </Link>
      </div>
    </div>
  );
}
