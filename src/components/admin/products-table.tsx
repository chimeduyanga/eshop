"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArchiveIcon, ArchiveRestoreIcon, SearchIcon } from "lucide-react";
import { toast } from "sonner";
import { ProductStatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn, formatDate, formatMnt } from "@/lib/utils";
import { setProductStatus } from "@/server/admin-actions";
import type { AdminProductRow } from "@/server/admin";

const STATUSES = [
  { value: "live", label: "Архивлаагүй" },
  { value: "all", label: "Бүх төлөв" },
  { value: "active", label: "Идэвхтэй" },
  { value: "draft", label: "Ноорог" },
  { value: "archived", label: "Архивласан" },
];

export function ProductsTable({ products }: { products: AdminProductRow[] }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("live");
  const [pending, start] = useTransition();
  const needle = q.trim().toLowerCase();
  const rows = products.filter(
    (p) =>
      (status === "all" || (status === "live" ? p.status !== "archived" : p.status === status)) &&
      (!needle || p.name.toLowerCase().includes(needle) || p.slug.includes(needle) || p.category.toLowerCase().includes(needle)),
  );

  const archive = (p: AdminProductRow) =>
    start(async () => {
      const to = p.status === "archived" ? "draft" : "archived";
      const r = await setProductStatus({ productId: p.id, status: to }).catch(() => ({ ok: false as const, error: "Алдаа гарлаа." }));
      if (r.ok) toast.success(to === "archived" ? `«${p.name}» архивлагдлаа` : `«${p.name}» ноорог болж сэргэлээ`);
      else toast.error(r.error);
    });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-80">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Бараа хайх…" aria-label="Бараа хайх" className="pl-8" />
        </div>
        <Select items={STATUSES} value={status} onValueChange={(v) => setStatus(v ?? "live")}>
          <SelectTrigger className="w-44" aria-label="Төлөвөөр шүүх">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground sm:ml-auto">
          {rows.length} / {products.length} бараа
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="pl-4">Бараа</TableHead>
              <TableHead>Төлөв</TableHead>
              <TableHead>Ангилал</TableHead>
              <TableHead className="text-right">Хувилбар</TableHead>
              <TableHead className="text-right">Нөөц</TableHead>
              <TableHead className="text-right">Үнэ (доод)</TableHead>
              <TableHead>Шинэчилсэн</TableHead>
              <TableHead className="pr-4">
                <span className="sr-only">Үйлдэл</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="pl-4">
                  <Link href={`/admin/products/${p.id}`} className="group flex items-center gap-3">
                    {p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail, any host
                      <img src={p.image} alt="" width={40} height={40} className="size-10 rounded-md bg-muted object-cover" />
                    ) : (
                      <span className="size-10 rounded-md bg-muted" />
                    )}
                    <span className="grid">
                      <span className="font-medium group-hover:underline">{p.name}</span>
                      <span className="text-xs text-muted-foreground">{p.slug}</span>
                    </span>
                  </Link>
                </TableCell>
                <TableCell>
                  <ProductStatusBadge status={p.status} />
                </TableCell>
                <TableCell>{p.category}</TableCell>
                <TableCell className="text-right tabular-nums">{p.variants}</TableCell>
                <TableCell className={cn("text-right tabular-nums", p.stock <= 5 && "font-medium text-amber-700")}>{p.stock}</TableCell>
                <TableCell className="text-right tabular-nums">{p.minPrice != null ? formatMnt(p.minPrice) : "—"}</TableCell>
                <TableCell className="text-muted-foreground">{formatDate(p.updatedAt)}</TableCell>
                <TableCell className="pr-4 text-right">
                  <Button variant="ghost" size="icon-sm" disabled={pending} onClick={() => archive(p)} aria-label={p.status === "archived" ? `${p.name} сэргээх` : `${p.name} архивлах`} title={p.status === "archived" ? "Сэргээх" : "Архивлах"}>
                    {p.status === "archived" ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                  Тохирох бараа алга.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
