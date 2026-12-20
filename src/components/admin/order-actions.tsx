"use client";

import { useState, useTransition } from "react";
import { AlertTriangleIcon, Loader2Icon, MailIcon, ReceiptIcon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { OrderStatus } from "@/db/schema";
import { ORDER_STATUS_LABELS } from "@/lib/order-state";
import { formatMnt, orderNumber } from "@/lib/utils";
import { refundOrder, resendConfirmation, retryEbarimt, updateOrderFulfillment } from "@/server/admin-actions";

const failed = { ok: false as const, error: "Алдаа гарлаа. Дахин оролдоно уу." };

/** Only the next steps the state machine allows for an admin are offered (the server checks again). */
export function FulfillmentCard({ orderId, status, next, carrier, trackingNumber }: { orderId: number; status: OrderStatus; next: OrderStatus[]; carrier: string | null; trackingNumber: string | null }) {
  const [pending, start] = useTransition();
  const [car, setCar] = useState(carrier ?? "");
  const [track, setTrack] = useState(trackingNumber ?? "");
  const needsTracking = next.includes("shipped");

  function go(to: OrderStatus) {
    start(async () => {
      const r = await updateOrderFulfillment({ orderId, to, carrier: car, trackingNumber: track }).catch(() => failed);
      if (r.ok) toast.success(`Төлөв: ${ORDER_STATUS_LABELS[to]}`);
      else toast.error(r.error);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Хүргэлт</CardTitle>
        <CardDescription>Одоогийн төлөв: {ORDER_STATUS_LABELS[status]}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {needsTracking && (
          <div className="grid grid-cols-[8rem_1fr] gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="carrier">Хүргэгч</Label>
              <Input id="carrier" value={car} onChange={(e) => setCar(e.target.value)} placeholder="Монгол шуудан" list="carriers" />
              <datalist id="carriers">
                <option value="Монгол шуудан" />
                <option value="Өөрийн хүргэлт" />
                <option value="UBCab" />
              </datalist>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="tracking">Tracking дугаар</Label>
              <Input id="tracking" value={track} onChange={(e) => setTrack(e.target.value)} className="font-mono text-xs" />
            </div>
          </div>
        )}
        {(status === "shipped" || status === "delivered") && trackingNumber && (
          <p className="text-sm text-muted-foreground">
            {carrier} · <span className="font-mono">{trackingNumber}</span>
          </p>
        )}
        {next.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {status === "pending" ? "Төлбөр орсны дараа бэлтгэж эхэлнэ." : "Энэ төлөвөөс хүргэлтийн дараагийн алхам байхгүй."}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {next.map((to) => (
              <Button key={to} onClick={() => go(to)} disabled={pending || (to === "shipped" && (!car.trim() || !track.trim()))} variant={to === "cancelled" ? "outline" : "default"}>
                {pending && <Loader2Icon className="animate-spin" />}
                {to === "cancelled" ? "Цуцлах" : `→ ${ORDER_STATUS_LABELS[to]}`}
              </Button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

type RefundItem = { id: number; name: string; options: string | null; qty: number; restockedQty: number; unitPriceMnt: number };

export function RefundDialog({ orderId, remaining, canRefund, items }: { orderId: number; remaining: number; canRefund: boolean; items: RefundItem[] }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(remaining));
  const [bankRef, setBankRef] = useState("");
  const [reason, setReason] = useState("");
  const [restock, setRestock] = useState<Record<number, number>>({});
  const [pending, start] = useTransition();
  const value = Number(amount);
  const amountOk = Number.isInteger(value) && value > 0 && value <= remaining;
  const valid = amountOk && bankRef.trim() !== "" && reason.trim() !== "";

  function confirm() {
    start(async () => {
      const r = await refundOrder({
        orderId,
        amountMnt: value,
        bankReference: bankRef,
        reason,
        restock: Object.entries(restock).map(([id, qty]) => ({ orderItemId: Number(id), qty })),
      }).catch(() => failed);
      if (!r.ok) return void toast.error(r.error);
      toast.success(`${formatMnt(value)} буцаалт бүртгэгдлээ`);
      if ("warning" in r && r.warning) toast.warning(r.warning);
      setOpen(false);
      setBankRef("");
      setReason("");
      setRestock({});
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" disabled={!canRefund || remaining <= 0} />}>
        <RotateCcwIcon /> Буцаалт бүртгэх
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Буцаалт · {orderNumber(orderId)}</DialogTitle>
          <DialogDescription>Ихдээ {formatMnt(remaining)} буцаах боломжтой.</DialogDescription>
        </DialogHeader>

        <div role="note" className="flex gap-2 rounded-lg border border-amber-600/30 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <p>
            <strong>Энэ товч мөнгө шилжүүлэхгүй.</strong> Эхлээд банкаар хэрэглэгч рүү гараар шилжүүлээд, гүйлгээний дугаарыг энд бүртгэнэ.
          </p>
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="refund-amount">Дүн (₮)</Label>
            <button type="button" className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" onClick={() => setAmount(String(remaining))}>
              Бүтэн дүн
            </button>
          </div>
          <Input id="refund-amount" type="number" inputMode="numeric" min={1} max={remaining} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!amountOk} className="tabular-nums" />
          {!amountOk && <p className="text-xs text-destructive">1₮ – {formatMnt(remaining)} хооронд бүхэл тоо оруулна уу.</p>}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="bank-ref">Банкны гүйлгээний дугаар</Label>
          <Input id="bank-ref" value={bankRef} onChange={(e) => setBankRef(e.target.value)} maxLength={100} className="font-mono" autoComplete="off" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="refund-reason">Шалтгаан</Label>
          <Textarea id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2} />
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Агуулахад буцааж оруулах</legend>
          {items.map((it) => {
            const max = it.qty - it.restockedQty;
            const id = `restock-${it.id}`;
            return (
              <div key={it.id} className="flex items-center gap-3 rounded-lg border p-2.5 text-sm">
                <label htmlFor={id} className="min-w-0 flex-1">
                  <span className="block truncate">
                    {it.qty} × {it.name}
                    {it.options && <span className="text-muted-foreground"> · {it.options}</span>}
                  </span>
                  {it.restockedQty > 0 && <span className="text-xs text-muted-foreground">{it.restockedQty} нь аль хэдийн буцаагдсан</span>}
                </label>
                <Input
                  id={id}
                  type="number"
                  min={0}
                  max={max}
                  disabled={max === 0}
                  value={restock[it.id] ?? 0}
                  onChange={(e) => setRestock((r) => ({ ...r, [it.id]: Math.max(0, Math.min(max, Math.trunc(Number(e.target.value) || 0))) }))}
                  className="w-20 tabular-nums"
                  aria-label={`${it.name} — буцааж оруулах тоо`}
                />
              </div>
            );
          })}
        </fieldset>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Болих</DialogClose>
          <Button variant="destructive" disabled={!valid || pending} onClick={confirm}>
            {pending && <Loader2Icon className="animate-spin" />}
            {amountOk ? `${formatMnt(value)} бүртгэх` : "Бүртгэх"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RetryEbarimtButton({ orderId }: { orderId: number }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await retryEbarimt({ orderId }).catch(() => failed);
          if (r.ok) toast.success("И-баримт шинэчлэгдлээ");
          else toast.error(r.error);
        })
      }
    >
      {pending ? <Loader2Icon className="animate-spin" /> : <ReceiptIcon />}
      Баримт дахин олгох
    </Button>
  );
}

export function ResendConfirmationButton({ orderId }: { orderId: number }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await resendConfirmation({ orderId }).catch(() => failed);
          if (r.ok) toast.success("Баталгаажуулах имэйлийг дахин илгээлээ");
          else toast.error(r.error);
        })
      }
    >
      {pending ? <Loader2Icon className="animate-spin" /> : <MailIcon />}
      Дахин илгээх
    </Button>
  );
}
