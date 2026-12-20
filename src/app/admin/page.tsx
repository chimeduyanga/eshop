import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangleIcon, ArrowDownRightIcon, ArrowUpRightIcon, CreditCardIcon, PlusIcon, ReceiptIcon } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { OrderStatusBadge, PaymentStatusBadge, Pill, ReceiptStatusBadge } from "@/components/admin/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/server";
import { cn, formatMnt, formatShortDate, orderNumber } from "@/lib/utils";
import { getDashboard } from "@/server/admin";

export const metadata: Metadata = { title: "Хянах самбар" };

const viewAll = cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground");

/** What the owner has to do in the Verify.MN console for each blocking code. */
const OWNER_HINTS: Record<string, string> = {
  INSUFFICIENT_BALANCE: "Verify.MN дансны үлдэгдэл хүрэлцэхгүй байна — консолоос цэнэглэнэ үү.",
  SETTINGS_INCOMPLETE: "Verify.MN-ийн QPay / И-баримтын тохиргоо дутуу байна.",
  UNAUTHORIZED: "Verify.MN API түлхүүр буруу эсвэл хүчингүй болсон.",
  SCOPE_NOT_ALLOWED: "API түлхүүрт шаардлагатай эрх (scope) олгогдоогүй.",
  IP_NOT_ALLOWED: "Серверийн IP Verify.MN-ийн зөвшөөрөгдсөн жагсаалтад алга.",
  ACCOUNT_FROZEN: "Verify.MN бүртгэл түр хаагдсан байна.",
  SERVICE_DISABLED: "Verify.MN-д энэ үйлчилгээ идэвхгүй байна.",
};

export default async function DashboardPage() {
  const user = await requireAdmin();
  const d = await getDashboard();
  const first = (user.name || user.email).split(/[\s@]/)[0];
  return (
    <>
      <PageHeader
        title={`Сайн байна уу, ${first}`}
        description="Дэлгүүрийн өнөөдрийн байдал."
        actions={
          <Link href="/admin/products/new" className={buttonVariants()}>
            <PlusIcon /> Шинэ бараа
          </Link>
        }
      />

      <div className="grid gap-6 p-4 md:p-8">
        {d.ownerAlerts.length > 0 && (
          <div role="alert" className="grid gap-1.5 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
            <p className="flex items-center gap-2 font-medium text-destructive">
              <AlertTriangleIcon className="size-4" /> Verify.MN дээр арга хэмжээ авах шаардлагатай
            </p>
            {d.ownerAlerts.map((a) => (
              <p key={a.code}>
                {OWNER_HINTS[a.code] ?? a.code} <span className="text-muted-foreground">({a.code})</span>
              </p>
            ))}
          </div>
        )}

        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {d.kpis.map((k) => (
            <Card key={k.label}>
              <CardHeader>
                <CardDescription>{k.label}</CardDescription>
                <CardTitle className="font-heading text-2xl font-normal tabular-nums md:text-3xl">{"money" in k ? formatMnt(k.money ?? 0) : k.count}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center gap-2 text-xs text-muted-foreground">
                {k.delta === null ? (
                  k.label.startsWith("Нөөц") ? (
                    <Link href="/admin/inventory?low=1" className="hover:underline">
                      Хувилбар нөхөх
                    </Link>
                  ) : (
                    "Өмнөх 30 хоногт өгөгдөлгүй"
                  )
                ) : (
                  <>
                    <span className={cn("inline-flex items-center gap-0.5 font-medium", k.delta >= 0 ? "text-emerald-700" : "text-red-700")}>
                      {k.delta >= 0 ? <ArrowUpRightIcon className="size-3.5" /> : <ArrowDownRightIcon className="size-3.5" />}
                      {Math.abs(k.delta)}%
                    </span>
                    өмнөх 30 хоногтой харьцуулахад
                  </>
                )}
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="grid gap-6 xl:grid-cols-3">
          <div className="min-w-0 xl:col-span-2">
            <RevenueChart series={d.series} />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Шилдэг бараа</CardTitle>
              <CardDescription>Орлогоор, сүүлийн 30 хоног</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {d.topProducts.length === 0 && <p className="text-sm text-muted-foreground">Одоогоор борлуулалт алга.</p>}
              {d.topProducts.map((p, i) => (
                <Link key={p.id} href={`/admin/products/${p.id}`} className="group flex items-center gap-3">
                  <span className="w-3 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail, any host (seed SVGs or ImageKit)
                    <img src={p.image} alt="" width={40} height={40} className="size-10 rounded-md bg-muted object-cover" />
                  ) : (
                    <span className="size-10 rounded-md bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium group-hover:underline">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{p.units} ширхэг</p>
                  </div>
                  <span className="font-medium tabular-nums">{formatMnt(p.revenue)}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 xl:grid-cols-3">
          <Card className="min-w-0 xl:col-span-2">
            <CardHeader>
              <CardTitle>Сүүлийн захиалгууд</CardTitle>
              <CardAction>
                <Link href="/admin/orders" className={viewAll}>
                  Бүгдийг харах
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Захиалга</TableHead>
                    <TableHead>Хэрэглэгч</TableHead>
                    <TableHead>Төлөв</TableHead>
                    <TableHead>Огноо</TableHead>
                    <TableHead className="pr-4 text-right">Нийт</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.recentOrders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="pl-4 font-medium">
                        <Link href={`/admin/orders/${o.id}`} className="hover:underline">
                          {orderNumber(o.id)}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-48 truncate">{o.address?.name ?? o.email}</TableCell>
                      <TableCell>
                        <OrderStatusBadge status={o.status} />
                      </TableCell>
                      <TableCell className="text-muted-foreground">{formatShortDate(o.createdAt)}</TableCell>
                      <TableCell className="pr-4 text-right tabular-nums">{formatMnt(o.totalMnt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Нөөц багассан</CardTitle>
              <CardDescription>{d.lowStock.length} хувилбар нөхөх шаардлагатай</CardDescription>
              <CardAction>
                <Link href="/admin/inventory?low=1" className={viewAll}>
                  Нөөц
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-2.5">
              {d.lowStock.length === 0 && <p className="text-sm text-muted-foreground">Бүх бараа хангалттай.</p>}
              {d.lowStock.slice(0, 7).map((v) => (
                <div key={v.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{v.productName}</p>
                    <p className="font-mono text-xs text-muted-foreground">{v.sku}</p>
                  </div>
                  <Pill tone={v.stock === 0 ? "bad" : "warn"}>{v.stock} үлдсэн</Pill>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCardIcon className="size-4" /> Төлбөрийн асуудал
              </CardTitle>
              <CardDescription>Буцаалт хэрэгтэй төлбөр ба сүүлийн 14 хоногийн алдаа</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2.5">
              {d.paymentsNeedingAction.length === 0 && d.paymentProblems.length === 0 && <p className="text-sm text-muted-foreground">Асуудал алга.</p>}
              {d.paymentsNeedingAction.map((p) => (
                <Link key={`p${p.id}`} href={`/admin/orders/${p.orderId}`} className="flex items-center justify-between gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-3 hover:bg-destructive/10">
                  <div className="min-w-0">
                    <p className="font-medium">{orderNumber(p.orderId)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatMnt(p.amountMnt)} · {p.error ?? "банкаар гараар буцаана"}
                    </p>
                  </div>
                  <PaymentStatusBadge status={p.status} />
                </Link>
              ))}
              {d.paymentProblems.map((e) => (
                <div key={`e${e.id}`} className="flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs">
                      {e.type} · {e.source}
                      {e.orderId && (
                        <>
                          {" · "}
                          <Link href={`/admin/orders/${e.orderId}`} className="hover:underline">
                            {orderNumber(e.orderId)}
                          </Link>
                        </>
                      )}
                    </p>
                    <p className="text-xs text-destructive">{e.error}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatShortDate(e.at)}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ReceiptIcon className="size-4" /> И-баримтын асуудал
              </CardTitle>
              <CardDescription>Олгогдоогүй, хариу тодорхойгүй эсвэл алдаатай баримт</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2.5">
              {d.receiptIssues.length === 0 && <p className="text-sm text-muted-foreground">Асуудал алга.</p>}
              {d.receiptIssues.map((r) => (
                <Link key={r.id} href={`/admin/orders/${r.orderId}`} className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-muted">
                  <div className="min-w-0">
                    <p className="font-medium">{orderNumber(r.orderId)}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{r.error ?? "—"}</p>
                  </div>
                  <ReceiptStatusBadge status={r.status} />
                </Link>
              ))}
            </CardContent>
          </Card>
        </section>
      </div>
    </>
  );
}
