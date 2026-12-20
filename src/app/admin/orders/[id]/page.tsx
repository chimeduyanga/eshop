import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FulfillmentCard, RefundDialog, ResendConfirmationButton, RetryEbarimtButton } from "@/components/admin/order-actions";
import { PageHeader } from "@/components/admin/page-header";
import { DetailSkeleton } from "@/components/admin/skeletons";
import { OrderStatusBadge, PaymentStatusBadge, ReceiptStatusBadge } from "@/components/admin/status-badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { EmailStatus, OrderStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth/server";
import { TIME_ZONE } from "@/lib/constants";
import { canTransition, nextStatusesFor, ORDER_STATUS_LABELS } from "@/lib/order-state";
import { cn, formatDate, formatMnt, orderNumber } from "@/lib/utils";
import { getAdminOrder } from "@/server/admin";
import { parseOrderId } from "@/server/orders";
import { ebarimtEnabled } from "@/server/payment-service";

export async function generateMetadata({ params }: PageProps<"/admin/orders/[id]">): Promise<Metadata> {
  return { title: `ORD-${(await params).id}` };
}

const time = new Intl.DateTimeFormat("mn-MN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE });
const PAID_LIKE: OrderStatus[] = ["paid", "processing", "shipped", "delivered", "partially_refunded"];
const EMAIL_KIND_LABELS: Record<string, string> = {
  confirmation: "Захиалга баталгаажсан",
  shipped: "Хүргэлтэд гарсан",
  delivered: "Хүргэгдсэн",
  refund: "Буцаалт",
  receipt: "И-баримт (сугалаа)",
};
const EMAIL_STATUS_LABELS: Record<EmailStatus, string> = { pending: "Хүлээгдэж буй", sent: "Илгээсэн", failed: "Амжилтгүй", skipped: "Илгээгээгүй" };

const ebarimtOn = () => {
  try {
    return ebarimtEnabled();
  } catch {
    return false;
  }
};

export default async function OrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  await requireAdmin();
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const id = parseOrderId((await params).id);
  const order = id ? await getAdminOrder(id) : null;
  if (!order) notFound();
  const a = order.shippingAddress;
  const remaining = order.totalMnt - order.refundedMnt;
  // Only fulfilment steps here; refunds have their own dialog, payments only come from Verify.MN.
  const next = nextStatusesFor(order.status, "admin");
  const canRefund = canTransition(order.status, "partially_refunded", "refund") || canTransition(order.status, "refunded", "refund");
  const latestReceipt = order.receipts.at(-1);
  const showRetry =
    ebarimtOn() &&
    ((latestReceipt && latestReceipt.status !== "issued" && latestReceipt.status !== "returned") ||
      (latestReceipt?.status === "issued" && latestReceipt.amountMnt !== remaining) ||
      (!latestReceipt && PAID_LIKE.includes(order.status)));

  const totals: [string, number][] = [
    ["Барааны дүн", order.subtotalMnt],
    ...(order.discountMnt ? [["Хөнгөлөлт", -order.discountMnt] as [string, number]] : []),
    ["Хүргэлт", order.shippingMnt],
  ];

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {orderNumber(order.id)} <OrderStatusBadge status={order.status} />
          </span>
        }
        description={`${formatDate(order.createdAt)} · QPay (Verify.MN)`}
        back={{ href: "/admin/orders", label: "Захиалга" }}
        actions={
          <RefundDialog
            orderId={order.id}
            remaining={remaining}
            canRefund={canRefund}
            items={order.items.map((it) => ({ id: it.id, name: it.name, options: it.options, qty: it.qty, restockedQty: it.restockedQty, unitPriceMnt: it.unitPriceMnt }))}
          />
        }
      />

      <div className="grid gap-6 p-4 md:p-8 xl:grid-cols-3">
        <div className="grid min-w-0 content-start gap-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Бараа</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {order.items.map((it) => (
                <div key={it.id} className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element -- order snapshot image, any host */}
                  <img src={it.imageUrl} alt="" width={56} height={56} className="size-14 rounded-lg bg-muted object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{it.name}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{it.sku}</span>
                      {it.options && ` · ${it.options}`}
                      {it.restockedQty > 0 && ` · ${it.restockedQty} агуулахад буцсан`}
                    </p>
                  </div>
                  <span className="hidden text-muted-foreground tabular-nums sm:inline">
                    {formatMnt(it.unitPriceMnt)} × {it.qty}
                  </span>
                  <span className="w-24 text-right font-medium tabular-nums">{formatMnt(it.unitPriceMnt * it.qty)}</span>
                </div>
              ))}
              <Separator />
              <dl className="ml-auto grid w-full max-w-xs gap-1.5 text-sm">
                {totals.map(([label, v]) => (
                  <div key={label} className="flex justify-between">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="tabular-nums">{v === 0 && label === "Хүргэлт" ? "Үнэгүй" : formatMnt(v)}</dd>
                  </div>
                ))}
                <div className="flex justify-between border-t pt-2 font-medium">
                  <dt>Нийт (НӨАТ орсон)</dt>
                  <dd className="tabular-nums">{formatMnt(order.totalMnt)}</dd>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <dt>Үүнд НӨАТ</dt>
                  <dd className="tabular-nums">{formatMnt(order.taxMnt)}</dd>
                </div>
                {order.refundedMnt > 0 && (
                  <>
                    <div className="flex justify-between text-destructive">
                      <dt>Буцаасан</dt>
                      <dd className="tabular-nums">−{formatMnt(order.refundedMnt)}</dd>
                    </div>
                    <div className="flex justify-between font-medium">
                      <dt>Цэвэр</dt>
                      <dd className="tabular-nums">{formatMnt(remaining)}</dd>
                    </div>
                  </>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Төлбөр</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {order.payments.length === 0 && <p className="text-muted-foreground">Нэхэмжлэх үүсээгүй.</p>}
              {order.payments.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs">{p.invoiceId ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatMnt(p.amountMnt)} · {p.paidAt ? `төлсөн ${time.format(p.paidAt)}` : `үүссэн ${time.format(p.createdAt)}`}
                      {p.error && <span className="text-destructive"> · {p.error}</span>}
                    </p>
                  </div>
                  <PaymentStatusBadge status={p.status} />
                </div>
              ))}
              {order.payments.some((p) => p.status === "paid_needs_refund" || p.status === "amount_mismatch") && (
                <p className="rounded-lg bg-destructive/5 p-3 text-destructive">
                  Энэ төлбөрийг хэрэглэгчид банкаар гараар буцаах шаардлагатай (захиалга цуцлагдсан эсвэл дүн зөрсөн). Буцаасны дараа Verify.MN-ийн консолд тэмдэглэнэ үү.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Түүх</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative grid gap-5 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-border">
                {[...order.events].reverse().map((e, i) => (
                  <li key={e.id} className="relative grid grid-cols-[1fr_auto] gap-x-4 pl-6">
                    <span className={cn("absolute top-1.5 left-0 size-[11px] rounded-full border-2 border-background ring-1 ring-foreground/20", i === 0 ? "bg-primary" : "bg-muted")} />
                    <p className="font-medium">{ORDER_STATUS_LABELS[e.status]}</p>
                    <time className="text-xs text-muted-foreground tabular-nums">{time.format(e.createdAt)}</time>
                    <p className="col-span-2 text-sm text-muted-foreground">
                      {e.note && `${e.note} `}
                      <span className="text-xs">· {e.actor}</span>
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6 md:grid-cols-2 xl:grid-cols-1">
          <FulfillmentCard orderId={order.id} status={order.status} next={next} carrier={order.carrier} trackingNumber={order.trackingNumber} />

          <Card>
            <CardHeader>
              <CardTitle>Хэрэглэгч</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <div>
                <p className="font-medium">{a?.name ?? "—"}</p>
                <a href={`mailto:${order.email}`} className="block text-muted-foreground hover:text-foreground hover:underline">
                  {order.email}
                </a>
                {order.phone && (
                  <a href={`tel:${order.phone}`} className="text-muted-foreground hover:text-foreground hover:underline">
                    {order.phone}
                  </a>
                )}
              </div>
              {a && (
                <div>
                  <p className="mb-1 text-xs font-medium text-muted-foreground">Хүргэлтийн хаяг · {order.shippingMethod === "express" ? "Шуурхай" : "Энгийн"}</p>
                  <address className="not-italic">
                    {a.city}, {a.district}, {a.khoroo}
                    <br />
                    {a.line1}
                    {a.note && (
                      <>
                        <br />
                        <span className="text-muted-foreground">{a.note}</span>
                      </>
                    )}
                  </address>
                </div>
              )}
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">И-баримт</p>
                <p>{order.receiptType === "organization" ? `Байгууллага · РД ${order.receiptCustomerRegNo}` : `Иргэн${order.receiptConsumerNo ? ` · ${order.receiptConsumerNo}` : ""}`}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>И-баримт</CardTitle>
              {showRetry && (
                <CardAction>
                  <RetryEbarimtButton orderId={order.id} />
                </CardAction>
              )}
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {order.receipts.length === 0 && <p className="text-muted-foreground">{ebarimtOn() ? "Баримт олгоогүй." : "И-баримт идэвхгүй (EBARIMT_ENABLED=false)."}</p>}
              {order.receipts.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs">{r.ddtd ?? "ДДТД —"}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatMnt(r.amountMnt)}
                      {r.vatMnt != null && ` · НӨАТ ${formatMnt(r.vatMnt)}`} · {r.attempts} оролдлого
                      {r.error && <span className="text-destructive"> · {r.error}</span>}
                    </p>
                  </div>
                  <ReceiptStatusBadge status={r.status} />
                </div>
              ))}
              <p className="text-xs text-muted-foreground">Сугалааны дугаар, QR-ыг Verify.MN-ийн дүрмээр хадгалдаггүй — хэрэглэгчид шууд илгээнэ.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Имэйл</CardTitle>
              {PAID_LIKE.includes(order.status) && (
                <CardAction>
                  <ResendConfirmationButton orderId={order.id} />
                </CardAction>
              )}
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {order.emails.length === 0 && <p className="text-muted-foreground">Имэйл илгээгээгүй.</p>}
              {order.emails.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="font-medium">{EMAIL_KIND_LABELS[m.kind] ?? m.kind}</p>
                    <p className="text-xs text-muted-foreground">
                      {time.format(m.at)}
                      {m.attempts > 1 && ` · ${m.attempts} оролдлого`}
                      {m.error && <span className={m.status === "failed" ? "text-destructive" : ""}> · {m.error}</span>}
                    </p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs", m.status === "sent" ? "bg-emerald-600/10 text-emerald-700" : m.status === "failed" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>
                    {EMAIL_STATUS_LABELS[m.status]}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          {order.refunds.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Буцаалт</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 text-sm">
                {order.refunds.map((r) => (
                  <div key={r.id} className="rounded-lg border p-3">
                    <p className="flex justify-between font-medium">
                      <span className="tabular-nums">{formatMnt(r.amountMnt)}</span>
                      <span className="text-xs font-normal text-muted-foreground">{time.format(r.createdAt)}</span>
                    </p>
                    <p className="font-mono text-xs">{r.bankReference}</p>
                    <p className="text-xs text-muted-foreground">{r.reason}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
