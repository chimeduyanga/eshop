"use client";

import { useState } from "react";
import Link from "next/link";
import { SearchIcon } from "lucide-react";
import { OrderStatusBadge } from "@/components/admin/status-badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { OrderStatus } from "@/db/schema";
import { formatMnt, formatShortDate, orderNumber } from "@/lib/utils";
import type { AdminOrderRow } from "@/server/admin";

const TABS: { value: string; label: string; statuses?: OrderStatus[] }[] = [
  { value: "all", label: "Бүгд" },
  { value: "todo", label: "Илгээх", statuses: ["paid", "processing"] },
  { value: "pending", label: "Төлбөр хүлээж буй", statuses: ["pending"] },
  { value: "shipped", label: "Хүргэлтэд", statuses: ["shipped"] },
  { value: "delivered", label: "Хүргэгдсэн", statuses: ["delivered"] },
  { value: "refunded", label: "Буцаалт", statuses: ["refunded", "partially_refunded"] },
  { value: "cancelled", label: "Цуцлагдсан", statuses: ["cancelled"] },
];
const inTab = (tab: string, s: OrderStatus) => TABS.find((t) => t.value === tab)?.statuses?.includes(s) ?? true;

// Client-side filter over the latest 500 orders (ASSUMPTION: enough for this shop's volume; server paging later).
export function OrdersTable({ orders }: { orders: AdminOrderRow[] }) {
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase().replace(/^ord-/, "");
  const rows = orders.filter(
    (o) => inTab(tab, o.status) && (!needle || [String(o.id), o.email, o.phone ?? "", o.address?.name ?? ""].some((s) => s.toLowerCase().includes(needle))),
  );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="max-w-full overflow-x-auto">
          <TabsList>
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="px-2.5">
                {t.label}
                <span className="text-xs text-muted-foreground tabular-nums">{orders.filter((o) => inTab(t.value, o.status)).length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative w-full sm:w-72 xl:ml-auto">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Дугаар, нэр, имэйл, утас" aria-label="Захиалга хайх" className="pl-8" />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="pl-4">Захиалга</TableHead>
              <TableHead>Огноо</TableHead>
              <TableHead>Хэрэглэгч</TableHead>
              <TableHead>Төлөв</TableHead>
              <TableHead className="text-right">Ширхэг</TableHead>
              <TableHead className="pr-4 text-right">Нийт</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((o) => (
              <TableRow key={o.id}>
                <TableCell className="pl-4 font-medium">
                  <Link href={`/admin/orders/${o.id}`} className="hover:underline">
                    {orderNumber(o.id)}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{formatShortDate(o.createdAt)}</TableCell>
                <TableCell>
                  <span className="grid">
                    <span>{o.address?.name ?? "—"}</span>
                    <span className="text-xs text-muted-foreground">
                      {o.email}
                      {o.phone && ` · ${o.phone}`}
                    </span>
                  </span>
                </TableCell>
                <TableCell>
                  <OrderStatusBadge status={o.status} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{o.items}</TableCell>
                <TableCell className="pr-4 text-right tabular-nums">
                  {formatMnt(o.totalMnt)}
                  {o.refundedMnt > 0 && <span className="block text-xs text-muted-foreground">−{formatMnt(o.refundedMnt)} буцаасан</span>}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                  Тохирох захиалга алга.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
