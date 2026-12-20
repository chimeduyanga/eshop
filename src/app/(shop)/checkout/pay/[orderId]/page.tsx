import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { Eyebrow } from "@/components/shop/section-heading";
import { PayPanel } from "@/components/shop/pay-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/server";
import { QPAY_RECIPIENT_NAME } from "@/lib/constants";
import { orderNumber } from "@/lib/utils";
import { getOrderForUser, parseOrderId } from "@/server/orders";
import { isMockPayments } from "@/server/payment-service";
import { currentPayment } from "@/server/payments";

export const metadata: Metadata = { title: "QPay төлбөр", robots: { index: false } };

export default function PayPage({ params }: PageProps<"/checkout/pay/[orderId]">) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
      <div className="mb-10 space-y-3">
        <Eyebrow>Төлбөр</Eyebrow>
        <h1 className="font-heading text-4xl font-medium tracking-tight md:text-5xl">QPay-аар төлөх</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-80 w-full rounded-2xl" />}>
        <Pay params={params} />
      </Suspense>
    </main>
  );
}

async function Pay({ params }: { params: PageProps<"/checkout/pay/[orderId]">["params"] }) {
  const { orderId: raw } = await params;
  const user = await requireUser(`/checkout/pay/${encodeURIComponent(raw)}`);
  const id = parseOrderId(raw);
  const order = id ? await getOrderForUser(id, user.id) : null;
  if (!order) notFound();
  if (order.status === "cancelled") redirect(`/checkout/cancel?order=${order.id}`);
  if (order.status !== "pending") redirect(`/checkout/success?order=${order.id}`);

  const payment = await currentPayment(db, order.id);
  if (!payment || (payment.status !== "creating" && payment.status !== "open")) redirect(`/checkout/cancel?order=${order.id}`);
  const mock = isMockPayments();

  const qr = payment.qrImage ? (
    // Base64 PNG straight from Verify.MN.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`data:image/png;base64,${payment.qrImage}`} alt={`${orderNumber(order.id)} төлбөрийн QR код`} className="aspect-square w-full" />
  ) : payment.qrText ? (
    <MockQr text={payment.qrText} label={mock ? "Туршилтын QR (уншигдахгүй)" : `${orderNumber(order.id)} төлбөрийн QR код`} />
  ) : (
    <div className="flex aspect-square items-center justify-center text-sm text-muted-foreground" role="status">
      Нэхэмжлэх бэлтгэж байна…
    </div>
  );

  return (
    <PayPanel
      orderId={order.id}
      orderNumber={orderNumber(order.id)}
      amountMnt={order.totalMnt}
      holdExpiresAt={order.holdExpiresAt?.toISOString() ?? null}
      qr={qr}
      urls={payment.urls ?? []}
      recipientName={QPAY_RECIPIENT_NAME}
      mockInvoiceId={mock ? payment.invoiceId : null}
      preparing={payment.status === "creating"}
    />
  );
}

/** A QR-looking picture for mock invoices (not scannable: there is nothing real to pay). */
function MockQr({ text, label }: { text: string; label: string }) {
  const n = 25;
  let seed = [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const rand = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507) >>> 0;
    return seed / 2 ** 32;
  };
  const finder = (x: number, y: number) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
  const cells: string[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!finder(x, y) && rand() > 0.5) cells.push(`M${x} ${y}h1v1h-1z`);
  const eye = (x: number, y: number) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} role="img" aria-label={label} className="aspect-square w-full" shapeRendering="crispEdges">
      <path d={cells.join("") + eye(0, 0) + eye(n - 7, 0) + eye(0, n - 7)} fill="#1c1410" fillRule="evenodd" />
    </svg>
  );
}
