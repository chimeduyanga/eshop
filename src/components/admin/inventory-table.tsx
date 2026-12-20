"use client";

import { useState } from "react";
import Link from "next/link";
import { SearchIcon } from "lucide-react";
import { toast } from "sonner";
import { StockPill } from "@/components/admin/status-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { setVariantStock } from "@/server/admin-actions";
import type { InventoryRow } from "@/server/admin";

/** Stock is edited inline and saved on blur (or Enter). A failed save puts the last saved value back. */
export function InventoryTable({ rows: all, lowOnlyDefault = false }: { rows: InventoryRow[]; lowOnlyDefault?: boolean }) {
  const [q, setQ] = useState("");
  const [lowOnly, setLowOnly] = useState(lowOnlyDefault);
  const [saved, setSaved] = useState<Record<number, number>>(() => Object.fromEntries(all.map((r) => [r.id, r.stock])));
  const [draft, setDraft] = useState<Record<number, string>>({});
  const stockOf = (r: InventoryRow) => saved[r.id];
  const needle = q.trim().toLowerCase();
  const rows = all.filter((r) => (!lowOnly || stockOf(r) <= r.threshold) && (!needle || r.productName.toLowerCase().includes(needle) || r.sku.toLowerCase().includes(needle)));
  const lowCount = all.filter((r) => stockOf(r) <= r.threshold).length;

  async function commit(r: InventoryRow) {
    const raw = draft[r.id];
    if (raw === undefined) return;
    const next = Number(raw);
    const clear = () =>
      setDraft((d) => {
        const rest = { ...d };
        delete rest[r.id];
        return rest;
      });
    if (raw.trim() === "" || !Number.isInteger(next) || next < 0) {
      clear();
      return void toast.error("Нөөц 0-ээс их бүхэл тоо байна.");
    }
    if (next === stockOf(r)) return clear();
    const res = await setVariantStock({ variantId: r.id, stock: next }).catch(() => ({ ok: false as const, error: "Хадгалж чадсангүй." }));
    clear();
    if (res.ok) {
      setSaved((s) => ({ ...s, [r.id]: next }));
      toast.success(`${r.sku}: нөөц ${next}`);
    } else toast.error(`${r.sku}: ${res.error}`);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative w-full sm:w-80">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Бараа эсвэл SKU хайх…" aria-label="Нөөц хайх" className="pl-8" />
        </div>
        <Label className="font-normal">
          <Switch checked={lowOnly} onCheckedChange={setLowOnly} />
          Зөвхөн бага үлдсэн
          <span className="rounded-full bg-amber-50 px-1.5 text-xs font-medium text-amber-800 tabular-nums ring-1 ring-amber-700/20">{lowCount}</span>
        </Label>
        <p className="text-sm text-muted-foreground sm:ml-auto">{rows.length} хувилбар</p>
      </div>

      <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="pl-4">Бараа</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Сонголт</TableHead>
              <TableHead className="w-28">Нөөц</TableHead>
              <TableHead className="text-right">Доод хязгаар</TableHead>
              <TableHead className="pr-4">Төлөв</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="pl-4">
                  <Link href={`/admin/products/${r.productId}`} className="group flex items-center gap-3">
                    {r.image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail, any host
                      <img src={r.image} alt="" width={36} height={36} className="size-9 rounded-md bg-muted object-cover" />
                    ) : (
                      <span className="size-9 rounded-md bg-muted" />
                    )}
                    <span className="font-medium group-hover:underline">{r.productName}</span>
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-xs">{r.sku}</TableCell>
                <TableCell className="text-muted-foreground">{[r.color, r.size].filter(Boolean).join(" · ") || "—"}</TableCell>
                <TableCell>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    aria-label={`${r.sku} нөөц`}
                    value={draft[r.id] ?? String(stockOf(r))}
                    onChange={(e) => setDraft((d) => ({ ...d, [r.id]: e.target.value }))}
                    onBlur={() => commit(r)}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    className="h-8 w-20 tabular-nums"
                  />
                </TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">{r.threshold}</TableCell>
                <TableCell className="pr-4">
                  <StockPill stock={stockOf(r)} threshold={r.threshold} />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                  {lowOnly ? "Бага үлдсэн бараа алга." : "Тохирох бараа алга."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
