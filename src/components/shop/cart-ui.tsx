"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { MinusIcon, PlusIcon, ShoppingBagIcon, TrashIcon, TruckIcon } from "lucide-react";
import { useShop, useShopState } from "@/components/shop/shop-provider";
import { ProductImage } from "@/components/shop/product-bits";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { FREE_SHIPPING_THRESHOLD_MNT } from "@/lib/constants";
import { cn, formatMnt } from "@/lib/utils";

const iconLink = "relative inline-flex size-9 items-center justify-center rounded-full transition-colors hover:bg-muted";

/* ---------- Header button ---------- */

export function CartButton() {
  return (
    <Suspense fallback={<CartButtonView count={null} />}>
      <LiveCartButton />
    </Suspense>
  );
}
function LiveCartButton() {
  return <CartButtonView count={useShopState().cart.count} />;
}
function CartButtonView({ count }: { count: number | null }) {
  const { setDrawerOpen } = useShop();
  return (
    <button type="button" onClick={() => setDrawerOpen(true)} aria-label={count ? `Сагс, ${count} бараа` : "Сагс"} className={iconLink}>
      <ShoppingBagIcon className="size-5" />
      {!!count && (
        <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-caramel px-1 text-[10px] font-semibold text-white tabular-nums">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </button>
  );
}

/* ---------- Drawer ---------- */

export function CartDrawer() {
  const { drawerOpen, setDrawerOpen } = useShop();
  return (
    <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
      <SheetContent side="right" className="w-full gap-0 bg-background p-0 sm:max-w-md">
        <SheetTitle className="border-b px-5 py-4 font-heading text-xl">Таны сагс</SheetTitle>
        <SheetDescription className="sr-only">Сагсанд байгаа бараа, тоо ширхэг, нийт дүн</SheetDescription>
        <Suspense fallback={<CartSkeleton />}>
          <CartContents variant="drawer" onNavigate={() => setDrawerOpen(false)} />
        </Suspense>
      </SheetContent>
    </Sheet>
  );
}

function CartSkeleton() {
  return (
    <div className="space-y-4 p-5" aria-busy aria-label="Ачаалж байна">
      {[0, 1].map((i) => (
        <div key={i} className="flex gap-4">
          <Skeleton className="size-20 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Contents (drawer and /cart page) ---------- */

export function CartContents({ variant, onNavigate }: { variant: "drawer" | "page"; onNavigate?: () => void }) {
  const { cart } = useShopState();
  const { setQty, add, pending } = useShop();
  const page = variant === "page";

  if (cart.lines.length === 0) {
    return (
      <div className={cn("flex flex-col items-center gap-4 px-6 py-16 text-center", page && "rounded-2xl border border-dashed")}>
        <ShoppingBagIcon className="size-10 text-caramel" />
        <p className="font-heading text-2xl">Таны сагс хоосон байна</p>
        <p className="max-w-xs text-sm text-muted-foreground">Таалагдсан бараагаа сагслаад, QPay-аар хэдхэн секундэд төлөөрэй.</p>
        <Link href="/products" onClick={onNavigate} className="mt-2 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Дэлгүүр хэсэх
        </Link>
        <Suggestions items={cart.suggestions} onAdd={add} onNavigate={onNavigate} />
      </div>
    );
  }

  const left = Math.max(0, FREE_SHIPPING_THRESHOLD_MNT - cart.subtotalMnt);
  const progress = Math.min(100, (cart.subtotalMnt / FREE_SHIPPING_THRESHOLD_MNT) * 100);

  const summary = (
    <div className={cn("space-y-4", page ? "rounded-2xl border bg-card p-6" : "border-t bg-card p-5")}>
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Барааны дүн</dt>
          <dd className="font-medium tabular-nums" data-testid="cart-subtotal">{formatMnt(cart.subtotalMnt)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Хүргэлт</dt>
          <dd>{left === 0 ? "Үнэгүй" : "Төлбөр хийх үед тооцно"}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">Үнэд НӨАТ багтсан. Төлбөрийг QPay-аар (Verify.MN) төлнө.</p>
      {cart.lines.some((l) => l.available) ? (
        <Link href="/checkout" onClick={onNavigate} className="inline-flex h-12 w-full items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Төлбөр төлөх
        </Link>
      ) : (
        <button type="button" disabled className="inline-flex h-12 w-full cursor-not-allowed items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground opacity-60">
          Төлбөр төлөх
        </button>
      )}
      {!page && (
        <Link href="/cart" onClick={onNavigate} className="block text-center text-sm underline underline-offset-4">
          Сагсыг дэлгэрэнгүй харах
        </Link>
      )}
    </div>
  );

  return (
    <div className={cn(page ? "grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start" : "flex min-h-0 flex-1 flex-col")}>
      <div className={cn(!page && "min-h-0 flex-1 overflow-y-auto")}>
        <div className={cn("space-y-2", page ? "mb-6" : "border-b px-5 py-4")} aria-live="polite">
          <p className="flex items-center gap-2 text-sm">
            <TruckIcon className="size-4 text-caramel" />
            {left === 0 ? "Танд үнэгүй хүргэлт хамаарна!" : `Үнэгүй хүргэлт хүртэл ${formatMnt(left)} дутуу байна`}
          </p>
          <div
            role="progressbar"
            aria-label="Үнэгүй хүргэлт хүртэлх явц"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            className="h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-caramel transition-[width] duration-500" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <ul className={cn("divide-y", page ? "border-y" : "px-5")} aria-label="Сагсанд байгаа бараа" data-pending={pending || undefined}>
          {cart.lines.map((l) => (
            <li key={l.variantId} className="flex gap-4 py-4" data-testid="cart-line">
              <Link href={`/products/${l.slug}`} onClick={onNavigate} className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted sm:size-24">
                <ProductImage src={l.image} alt={l.name} sizes="96px" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex justify-between gap-3">
                  <Link href={`/products/${l.slug}`} onClick={onNavigate} className="font-heading text-lg leading-snug hover:underline">
                    {l.name}
                  </Link>
                  <span className="shrink-0 text-sm font-medium tabular-nums">{formatMnt(l.priceMnt * l.qty)}</span>
                </div>
                {l.options && <p className="text-xs text-muted-foreground">{l.options}</p>}
                {!l.available ? (
                  <p className="text-xs text-destructive">Дууссан — төлбөрт тооцогдохгүй</p>
                ) : l.qty > l.stock ? (
                  <p className="text-xs text-caramel">Зөвхөн {l.stock} ширхэг үлдсэн</p>
                ) : null}
                <div className="mt-auto flex items-center justify-between pt-2">
                  <QtyStepper name={l.name} qty={l.qty} max={Math.min(99, Math.max(l.stock, 1))} onChange={(q) => setQty(l.variantId, q)} />
                  <button type="button" onClick={() => setQty(l.variantId, 0)} aria-label={`${l.name}: сагснаас хасах`} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive">
                    <TrashIcon className="size-3.5" /> Хасах
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <div className={cn(page ? "mt-12" : "px-5 pb-5")}>
          <Suggestions items={cart.suggestions} onAdd={add} onNavigate={onNavigate} />
        </div>
      </div>
      {page ? <div className="lg:sticky lg:top-24">{summary}</div> : summary}
    </div>
  );
}

function QtyStepper({ name, qty, max, onChange }: { name: string; qty: number; max: number; onChange: (q: number) => void }) {
  return (
    <div className="flex h-9 items-center rounded-full border">
      <button type="button" aria-label={`${name}: тоо хасах`} onClick={() => onChange(qty - 1)} className="flex size-9 items-center justify-center">
        <MinusIcon className="size-3.5" />
      </button>
      <span className="w-6 text-center text-sm tabular-nums" aria-label={`${name}: тоо ${qty}`}>
        {qty}
      </span>
      <button type="button" aria-label={`${name}: тоо нэмэх`} disabled={qty >= max} onClick={() => onChange(qty + 1)} className="flex size-9 items-center justify-center disabled:opacity-30">
        <PlusIcon className="size-3.5" />
      </button>
    </div>
  );
}

/** "Complete the look". */
function Suggestions({
  items,
  onAdd,
  onNavigate,
}: {
  items: ReturnType<typeof useShopState>["cart"]["suggestions"];
  onAdd: ReturnType<typeof useShop>["add"];
  onNavigate?: () => void;
}) {
  const [adding, setAdding] = useState<number | null>(null);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="look-title" className="w-full pt-6 text-left">
      <h2 id="look-title" className="mb-3 text-xs tracking-[0.2em] text-muted-foreground uppercase">
        Иж бүрдлийг гүйцээх
      </h2>
      <ul className="space-y-3">
        {items.map((s) => (
          <li key={s.id} className="flex items-center gap-3">
            <Link href={`/products/${s.slug}`} onClick={onNavigate} className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-muted">
              <ProductImage src={s.image} alt={s.name} sizes="56px" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/products/${s.slug}`} onClick={onNavigate} className="block truncate text-sm hover:underline">
                {s.name}
              </Link>
              <p className="text-xs text-muted-foreground">{formatMnt(s.priceMnt)}</p>
            </div>
            {s.quickAddVariantId ? (
              <button
                type="button"
                disabled={adding === s.id}
                onClick={async () => {
                  setAdding(s.id);
                  await onAdd(s.quickAddVariantId!, 1);
                  setAdding(null);
                }}
                className="h-8 rounded-full border px-3 text-xs font-medium hover:bg-muted disabled:opacity-50"
              >
                {adding === s.id ? "…" : "Нэмэх"}
              </button>
            ) : (
              <Link href={`/products/${s.slug}`} onClick={onNavigate} className="h-8 rounded-full border px-3 text-xs leading-8 font-medium hover:bg-muted">
                Сонгох
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
