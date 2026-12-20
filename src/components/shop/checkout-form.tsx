"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { LockIcon } from "lucide-react";
import type { Address } from "@/db/schema";
import { ProductImage } from "@/components/shop/product-bits";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CartLine } from "@/lib/cart";
import { UB_DISTRICTS } from "@/lib/checkout-form";
import { FREE_SHIPPING_THRESHOLD_MNT, SHIPPING_OPTIONS } from "@/lib/constants";
import { quote } from "@/lib/pricing";
import { cn, formatMnt } from "@/lib/utils";
import { placeOrder } from "@/server/checkout-actions";

type Props = { lines: CartLine[]; subtotalMnt: number; defaults: Address | null };

export function CheckoutForm({ lines, subtotalMnt, defaults }: Props) {
  const [state, action, pending] = useActionState(placeOrder, null);
  const v = (k: string, fallback = "") => state?.values?.[k] ?? fallback;
  const [method, setMethod] = useState<"standard" | "express">("standard");
  const [receipt, setReceipt] = useState<"citizen" | "organization">("citizen");
  const q = quote(subtotalMnt, method);
  const err = state?.fieldErrors ?? {};

  return (
    <form action={action} className="grid gap-10 lg:grid-cols-[1fr_24rem] lg:items-start" noValidate>
      <div className="space-y-10">
        <Fieldset legend="Хүргэлтийн хаяг" hint="Одоогоор зөвхөн Улаанбаатар хотод хүргэнэ.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="name" label="Хүлээн авагчийн нэр" error={err.name}>
              <Input id="name" name="name" autoComplete="name" required maxLength={80} defaultValue={v("name", defaults?.name)} className="h-11" aria-invalid={!!err.name} aria-describedby={err.name ? "name-error" : undefined} />
            </Field>
            <Field id="phone" label="Утас" error={err.phone}>
              <Input id="phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={11} placeholder="8 оронтой" defaultValue={v("phone", defaults?.phone)} className="h-11" aria-invalid={!!err.phone} aria-describedby={err.phone ? "phone-error" : undefined} />
            </Field>
            <Field id="district" label="Дүүрэг" error={err.district}>
              <select
                id="district"
                name="district"
                required
                defaultValue={v("district", defaults?.district ?? "")}
                aria-invalid={!!err.district}
                aria-describedby={err.district ? "district-error" : undefined}
                className="h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
              >
                <option value="" disabled>
                  Сонгох
                </option>
                {UB_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="khoroo" label="Хороо" error={err.khoroo}>
              <Input id="khoroo" name="khoroo" type="number" inputMode="numeric" min={1} max={45} required defaultValue={v("khoroo", defaults?.khoroo ? String(parseInt(defaults.khoroo)) : "")} className="h-11" aria-invalid={!!err.khoroo} aria-describedby={err.khoroo ? "khoroo-error" : undefined} />
            </Field>
          </div>
          <Field id="line1" label="Дэлгэрэнгүй хаяг" error={err.line1}>
            <Input id="line1" name="line1" autoComplete="street-address" required maxLength={200} placeholder="Хороолол, байр, орц, давхар, тоот" defaultValue={v("line1", defaults?.line1)} className="h-11" aria-invalid={!!err.line1} aria-describedby={err.line1 ? "line1-error" : undefined} />
          </Field>
          <Field id="note" label="Жолоочид хэлэх зүйл (заавал биш)" error={err.note}>
            <Textarea id="note" name="note" maxLength={200} rows={2} placeholder="Орцны код, хүлээн авах цаг…" defaultValue={v("note", defaults?.note)} />
          </Field>
        </Fieldset>

        <Fieldset legend="Хүргэлт">
          <div className="grid gap-3 sm:grid-cols-2">
            {(Object.keys(SHIPPING_OPTIONS) as (keyof typeof SHIPPING_OPTIONS)[]).map((m) => {
              const price = quote(subtotalMnt, m).shippingMnt;
              return (
                <Choice key={m} name="shippingMethod" value={m} checked={method === m} onChange={() => setMethod(m)}>
                  <span className="font-medium">{SHIPPING_OPTIONS[m].label}</span>
                  <span className="text-sm text-muted-foreground">{price === 0 ? "Үнэгүй" : formatMnt(price)}</span>
                </Choice>
              );
            })}
          </div>
          {subtotalMnt < FREE_SHIPPING_THRESHOLD_MNT && (
            <p className="text-xs text-muted-foreground">{formatMnt(FREE_SHIPPING_THRESHOLD_MNT)}-с дээш захиалгад стандарт хүргэлт үнэгүй.</p>
          )}
        </Fieldset>

        <Fieldset legend="И-баримт">
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice name="receiptType" value="citizen" checked={receipt === "citizen"} onChange={() => setReceipt("citizen")}>
              <span className="font-medium">Хувь хүн</span>
            </Choice>
            <Choice name="receiptType" value="organization" checked={receipt === "organization"} onChange={() => setReceipt("organization")}>
              <span className="font-medium">Байгууллага</span>
            </Choice>
          </div>
          {receipt === "citizen" ? (
            <Field id="consumerNo" label="ebarimt.mn хэрэглэгчийн дугаар (заавал биш, 8 орон)" error={err.consumerNo}>
              <Input id="consumerNo" name="consumerNo" inputMode="numeric" maxLength={8} defaultValue={v("consumerNo")} className="h-11" aria-invalid={!!err.consumerNo} aria-describedby={err.consumerNo ? "consumerNo-error" : undefined} />
            </Field>
          ) : (
            <Field id="customerRegNo" label="Байгууллагын регистрийн дугаар (7 орон)" error={err.customerRegNo}>
              <Input id="customerRegNo" name="customerRegNo" inputMode="numeric" maxLength={7} required defaultValue={v("customerRegNo")} className="h-11" aria-invalid={!!err.customerRegNo} aria-describedby={err.customerRegNo ? "customerRegNo-error" : undefined} />
            </Field>
          )}
        </Fieldset>
      </div>

      <aside aria-label="Захиалгын дүн" className="space-y-5 rounded-2xl border bg-card p-6 lg:sticky lg:top-24">
        <h2 className="font-heading text-xl">Таны захиалга</h2>
        <ul className="space-y-3">
          {lines.map((l) => (
            <li key={l.variantId} className="flex items-center gap-3 text-sm">
              <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                <ProductImage src={l.image} alt="" sizes="56px" />
                <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-foreground text-[10px] text-background tabular-nums">{l.qty}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{l.name}</span>
                {l.options && <span className="block text-xs text-muted-foreground">{l.options}</span>}
              </span>
              <span className="tabular-nums">{formatMnt(l.priceMnt * l.qty)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1.5 border-t pt-4 text-sm">
          <Row label="Барааны дүн" value={formatMnt(q.subtotalMnt)} />
          <Row label="Хүргэлт" value={q.shippingMnt === 0 ? "Үнэгүй" : formatMnt(q.shippingMnt)} />
          <div className="flex justify-between border-t pt-3 text-base font-semibold">
            <dt>Нийт</dt>
            <dd className="tabular-nums" data-testid="checkout-total">
              {formatMnt(q.totalMnt)}
            </dd>
          </div>
          <p className="text-xs text-muted-foreground">НӨАТ {formatMnt(q.taxMnt)} багтсан</p>
        </dl>
        {state?.error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
          <LockIcon className="size-4" />
          {pending ? "Нэхэмжлэх үүсгэж байна…" : "QPay-аар төлөх"}
        </button>
        <p className="text-xs text-muted-foreground">
          Дараагийн алхамд QPay QR код гарна. Бараа таны нэр дээр 30 минут хадгалагдана. Захиалга өгснөөр{" "}
          <Link href="/legal/terms" className="underline underline-offset-4 hover:text-foreground">
            Үйлчилгээний нөхцөл
          </Link>
          ,{" "}
          <Link href="/legal/shipping-returns" className="underline underline-offset-4 hover:text-foreground">
            Хүргэлт ба буцаалт
          </Link>
          -ыг зөвшөөрнө.
        </p>
      </aside>
    </form>
  );
}

function Fieldset({ legend, hint, children }: { legend: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-4 font-heading text-2xl">{legend}</legend>
      {hint && <p className="-mt-2 text-sm text-muted-foreground">{hint}</p>}
      {children}
    </fieldset>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function Choice({ name, value, checked, onChange, children }: { name: string; value: string; checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50", checked ? "border-foreground bg-muted/40" : "hover:bg-muted/30")}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-1 accent-foreground" />
      <span className="flex flex-col gap-0.5">{children}</span>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
