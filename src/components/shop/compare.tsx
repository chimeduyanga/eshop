"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRightIcon, CheckIcon, ScaleIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { ProductImage } from "@/components/shop/product-bits";
import { cn } from "@/lib/utils";

// Compare list: 2–4 products, kept in localStorage (no account needed), shared across tabs.

export const COMPARE_MAX = 4;
const KEY = "maison:compare";
export type CompareItem = { id: number; slug: string; name: string; image: string | null };

const listeners = new Set<() => void>();
let cache: { raw: string | null; items: CompareItem[] } = { raw: null, items: [] };

function read(): CompareItem[] {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    let items: CompareItem[] = [];
    try {
      const parsed = JSON.parse(raw ?? "[]");
      if (Array.isArray(parsed)) items = parsed.filter((x) => x && typeof x.slug === "string" && typeof x.id === "number").slice(0, COMPARE_MAX);
    } catch {
      /* corrupted entry: start over */
    }
    cache = { raw, items };
  }
  return cache.items;
}
function write(items: CompareItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
const EMPTY: CompareItem[] = [];

export function useCompare() {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    items,
    has: (id: number) => items.some((i) => i.id === id),
    toggle(item: CompareItem) {
      const now = read();
      if (now.some((i) => i.id === item.id)) return write(now.filter((i) => i.id !== item.id));
      if (now.length >= COMPARE_MAX) {
        toast.error(`Нэг дор ${COMPARE_MAX} хүртэл бараа харьцуулна.`);
        return;
      }
      write([...now, item]);
    },
    remove: (id: number) => write(read().filter((i) => i.id !== id)),
    clear: () => write([]),
  };
}

export const compareHref = (items: CompareItem[]) => `/compare?p=${items.map((i) => encodeURIComponent(i.slug)).join(",")}`;

export function CompareToggle({ item, className, withLabel }: { item: CompareItem; className?: string; withLabel?: boolean }) {
  const { has, toggle } = useCompare();
  const on = has(item.id);
  return (
    <button
      type="button"
      onClick={() => toggle(item)}
      aria-pressed={on}
      aria-label={`${item.name}: харьцуулах`}
      title={on ? "Харьцуулахаас хасах" : "Харьцуулах"}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full transition-colors",
        withLabel ? "h-12 border px-5 text-sm font-medium hover:bg-muted" : "size-9 bg-background/90 shadow-sm hover:bg-background",
        on && "border-primary",
        className,
      )}
    >
      {on ? <CheckIcon className="size-4 text-caramel" /> : <ScaleIcon className="size-4" />}
      {withLabel && (on ? "Харьцуулж байна" : "Харьцуулах")}
    </button>
  );
}

/** Bottom tray, shown while 1+ products are picked. */
export function CompareTray() {
  const { items, remove, clear } = useCompare();
  if (items.length === 0) return null;
  return (
    <div role="region" aria-label="Харьцуулах бараа" className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
        <ul className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
          {items.map((i) => (
            <li key={i.id} className="relative shrink-0">
              <span className="relative block size-12 overflow-hidden rounded-lg bg-muted" title={i.name}>
                <ProductImage src={i.image} alt={i.name} sizes="48px" />
              </span>
              <button type="button" onClick={() => remove(i.id)} aria-label={`${i.name}: хасах`} className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background">
                <XIcon className="size-3" />
              </button>
            </li>
          ))}
          {Array.from({ length: COMPARE_MAX - items.length }, (_, k) => (
            <li key={`empty-${k}`} className="hidden size-12 shrink-0 rounded-lg border border-dashed sm:block" aria-hidden />
          ))}
        </ul>
        <button type="button" onClick={clear} className="hidden text-xs text-muted-foreground underline underline-offset-4 sm:block">
          Цэвэрлэх
        </button>
        {items.length >= 2 ? (
          <Link href={compareHref(items)} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground">
            Харьцуулах ({items.length}) <ArrowRightIcon className="size-4" />
          </Link>
        ) : (
          <span className="shrink-0 text-xs text-muted-foreground">Дахиад нэг бараа сонгоно уу</span>
        )}
      </div>
    </div>
  );
}
