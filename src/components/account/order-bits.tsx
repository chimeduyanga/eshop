import Link from "next/link";
import { ArrowRightIcon, CheckIcon } from "lucide-react";
import type { Address, OrderStatus } from "@/db/schema";
import { ORDER_STATUS_LABELS } from "@/lib/order-state";
import { cn, formatDate, formatMnt, formatShortDate, orderNumber } from "@/lib/utils";
import type { CustomerOrder, CustomerOrderRow } from "@/server/orders";

const DOT: Record<OrderStatus, string> = {
  pending: "bg-amber-500",
  paid: "bg-muted-foreground",
  processing: "bg-muted-foreground",
  shipped: "bg-caramel",
  delivered: "bg-emerald-600",
  cancelled: "bg-destructive",
  refunded: "bg-destructive",
  partially_refunded: "bg-amber-500",
};

export function OrderStatusPill({ status }: { status: OrderStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-0.5 text-xs font-medium whitespace-nowrap">
      <span className={cn("size-1.5 rounded-full", DOT[status])} />
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}

export function OrderCard({ order }: { order: CustomerOrderRow }) {
  return (
    <div className="rounded-2xl border bg-card transition-colors hover:border-foreground/25">
      <Link href={`/account/orders/${order.id}`} className="group flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex -space-x-3">
          {order.images.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- order snapshot image, any host
            <img key={i} src={src} alt="" width={64} height={64} className="size-16 rounded-xl bg-muted object-cover ring-3 ring-card" />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-medium">{orderNumber(order.id)}</span>
            <OrderStatusPill status={order.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatDate(order.createdAt)} · {order.itemCount} ширхэг
          </p>
        </div>
        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <span className="font-medium tabular-nums">{formatMnt(order.totalMnt)}</span>
          <span className="flex items-center gap-1 text-sm text-muted-foreground group-hover:text-foreground">
            Дэлгэрэнгүй
            <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>
      {order.status === "pending" && (
        <div className="border-t px-4 py-2.5 text-right sm:px-5">
          <Link href={`/checkout/pay/${order.id}`} className="text-sm font-medium text-caramel underline underline-offset-4">
            Төлбөр үргэлжлүүлэх
          </Link>
        </div>
      )}
    </div>
  );
}

const STEPS: OrderStatus[] = ["paid", "processing", "shipped", "delivered"];

/** Happy path shows the four steps (upcoming ones hollow); otherwise what actually happened, in order. */
export function OrderTimeline({ order }: { order: CustomerOrder }) {
  const at = (s: OrderStatus) => order.events.findLast((e) => e.status === s)?.at;
  const rows = STEPS.includes(order.status)
    ? STEPS.map((status) => ({ status, at: at(status) }))
    : order.events.filter((e, i, all) => all.findIndex((x) => x.status === e.status) === i).map((e) => ({ status: e.status, at: at(e.status) }));
  return (
    <ol>
      {rows.map(({ status, at: when }, i) => {
        const bad = status === "refunded" || status === "cancelled";
        return (
          <li key={status} className="relative flex gap-4 pb-7 last:pb-0">
            {i < rows.length - 1 && <span className={cn("absolute top-7 bottom-1 left-3 w-px", rows[i + 1].at ? "bg-foreground/70" : "bg-border")} />}
            <span className={cn("relative grid size-6 shrink-0 place-items-center rounded-full border", when ? "border-foreground bg-foreground text-background" : "bg-background", bad && "border-destructive bg-destructive")}>
              {when && <CheckIcon className="size-3.5" strokeWidth={3} />}
            </span>
            <div className={cn("-mt-0.5 min-w-0", !when && "text-muted-foreground")}>
              <p className="font-medium">{ORDER_STATUS_LABELS[status]}</p>
              <p className="text-sm text-muted-foreground">{when ? formatShortDate(when) : "Хүлээгдэж байна"}</p>
              {status === "shipped" && when && order.carrier && (
                <p className="mt-1 text-sm">
                  {order.carrier} · <span className="font-mono break-all">{order.trackingNumber}</span>
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function AddressLines({ address }: { address: Address }) {
  return (
    <address className="text-sm leading-6 text-muted-foreground not-italic">
      {address.city}, {address.district}, {address.khoroo}
      <br />
      {address.line1}
      {address.note && (
        <>
          <br />
          {address.note}
        </>
      )}
    </address>
  );
}
