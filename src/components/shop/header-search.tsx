"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CameraIcon, Loader2Icon, SearchIcon, SparklesIcon } from "lucide-react";
import { openStylist } from "@/components/shop/stylist";
import { cn, formatMnt } from "@/lib/utils";

type Suggestions = {
  products: { slug: string; name: string; categoryName: string; priceMnt: number; image: string | null }[];
  categories: { slug: string; name: string }[];
};
type Option = { href: string; label: string; detail?: string; image?: string | null };

/** WAI-ARIA combobox: type → debounced suggestions; ↑/↓ to move, Enter to open, Esc to close. Enter with nothing selected searches /products. */
export function HeaderSearch({ className, autoFocus, onNavigate }: { className?: string; autoFocus?: boolean; onNavigate?: () => void }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState("");
  const [data, setData] = useState<Suggestions | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return; // stale suggestions stay hidden: showList requires 2+ characters
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        if (res.ok) {
          setData(await res.json());
          setActive(-1);
        }
      } catch {
        /* aborted or offline: keep the previous suggestions */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const options: Option[] = [
    ...(data?.categories ?? []).map((c) => ({ href: `/categories/${c.slug}`, label: c.name, detail: "Ангилал" })),
    ...(data?.products ?? []).map((p) => ({ href: `/products/${p.slug}`, label: p.name, detail: `${p.categoryName} · ${formatMnt(p.priceMnt)}`, image: p.image })),
  ];
  const term = q.trim();
  const showList = open && term.length >= 2 && data !== null;

  function go(href: string) {
    setOpen(false);
    setQ("");
    onNavigate?.();
    router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, -1));
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0 && options[active]) go(options[active].href);
      else if (term) go(`/products?q=${encodeURIComponent(term)}`);
    }
  }

  return (
    <div ref={box} className={cn("relative", className)}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        role="combobox"
        aria-label="Бараа хайх"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
        autoFocus={autoFocus}
        placeholder="Хайх: ваар, сүлжмэл, гэрэл…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-9 w-full rounded-full border bg-card/70 pr-9 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
      />
      {loading && <Loader2Icon className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      {showList && (
        <div className="absolute top-full right-0 left-0 z-50 mt-2 min-w-72 overflow-hidden rounded-2xl border bg-popover shadow-lg">
          <ul id={`${id}-list`} role="listbox" aria-label="Хайлтын санал" className="max-h-96 overflow-y-auto p-1.5">
            {options.map((o, i) => (
              <li
                key={o.href}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => go(o.href)}
                onPointerMove={() => setActive(i)}
                className={cn("flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2", i === active && "bg-muted")}
              >
                {o.image !== undefined && (
                  <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {o.image && <Image src={o.image} alt="" fill sizes="40px" className="object-cover" />}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm">{o.label}</span>
                  {o.detail && <span className="block truncate text-xs text-muted-foreground">{o.detail}</span>}
                </span>
              </li>
            ))}
            {options.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">“{term}” — илэрц олдсонгүй.</li>}
          </ul>
          <button
            type="button"
            onClick={() => go(`/products?q=${encodeURIComponent(term)}`)}
            className="flex w-full items-center gap-2 border-t px-4 py-3 text-left text-sm hover:bg-muted"
          >
            <SearchIcon className="size-4" /> “{term}” гэж бүх бараанаас хайх
          </button>
          <div className="grid grid-cols-2 border-t text-sm">
            <button type="button" onClick={() => go("/search/visual")} className="flex items-center gap-2 px-4 py-3 text-left hover:bg-muted">
              <CameraIcon className="size-4" /> Зургаар хайх
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
                openStylist();
              }}
              className="flex items-center gap-2 border-l px-4 py-3 text-left hover:bg-muted"
            >
              <SparklesIcon className="size-4 text-caramel" /> Стилистээс асуух
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
