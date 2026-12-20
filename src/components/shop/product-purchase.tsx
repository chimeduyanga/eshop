"use client";

import { useEffect, useRef, useState } from "react";
import { MinusIcon, PlusIcon, RotateCcwIcon, SparklesIcon, TruckIcon } from "lucide-react";
import { CompareToggle } from "@/components/shop/compare";
import { ProductImage } from "@/components/shop/product-bits";
import { useShop } from "@/components/shop/shop-provider";
import { openStylist } from "@/components/shop/stylist";
import { WishButton } from "@/components/shop/wish-button";
import type { Color } from "@/db/schema";
import { FREE_SHIPPING_THRESHOLD_MNT } from "@/lib/constants";
import { cn, formatMnt } from "@/lib/utils";

type Variant = { id: number; sku: string; color: string | null; size: string | null; priceMnt: number; compareAtMnt: number | null; stock: number };
type Media = { type: "image" | "video"; url: string; alt: string };

const LOW_STOCK = 5;

/**
 * Gallery + buy box, laid out like the reference: sticky gallery with vertical thumbnails on the left; on the right
 * the intro (category, name, rating), price, description, colour, size, quantity + "add · total" + heart, stock dot,
 * compare / ask the stylist, two perks, then the details accordion. A colour picks its own image; a size must be chosen.
 */
export function ProductPurchase({
  productId,
  slug,
  name,
  colors,
  variants,
  media,
  intro,
  description,
  details,
}: {
  productId: number;
  slug: string;
  name: string;
  colors: Color[];
  variants: Variant[];
  media: Media[];
  intro: React.ReactNode;
  description: string;
  details: React.ReactNode;
}) {
  const { add } = useShop();
  const [adding, setAdding] = useState(false);
  const colorNames = [...new Set(variants.map((v) => v.color).filter((c): c is string => !!c))];
  const sizes = [...new Set(variants.map((v) => v.size).filter((s): s is string => !!s))];
  const [color, setColor] = useState<string | null>(colorNames[0] ?? null);
  const [size, setSize] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [sizeError, setSizeError] = useState(false);

  // Gallery: the chosen color's own image (if any) leads, then the product media.
  const colorImage = colors.find((c) => c.name === color)?.image;
  const gallery: Media[] = [
    ...(colorImage ? [{ type: "image" as const, url: colorImage, alt: `${name} · ${color}` }] : []),
    ...media.filter((m) => m.url !== colorImage),
  ];
  const [shown, setShown] = useState(0);
  const current = gallery[Math.min(shown, gallery.length - 1)];

  const forColor = variants.filter((v) => (color ? v.color === color : true));
  const selected = sizes.length ? forColor.find((v) => v.size === size) : forColor[0];
  const display = selected ?? forColor[0] ?? variants[0];
  const stock = selected ? selected.stock : forColor.reduce((s, v) => s + v.stock, 0);
  const soldOut = stock === 0;
  const onSale = display.compareAtMnt != null && display.compareAtMnt > display.priceMnt;
  const savePct = onSale ? Math.round((1 - display.priceMnt / display.compareAtMnt!) * 100) : 0;

  async function addToCart() {
    if (sizes.length && !size) {
      setSizeError(true);
      return;
    }
    if (!selected || soldOut || adding) return;
    setAdding(true);
    // The preview lets the drawer show the new line instantly; the server's answer then replaces it.
    const ok = await add(selected.id, qty, {
      variantId: selected.id,
      productId,
      slug,
      name,
      image: colorImage ?? media.find((m) => m.type === "image")?.url ?? null,
      options: [selected.color, selected.size].filter(Boolean).join(" · ") || null,
      priceMnt: selected.priceMnt,
      compareAtMnt: selected.compareAtMnt,
      stock: selected.stock,
      available: true,
    });
    setAdding(false);
    if (ok) setQty(1);
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
      {/* Gallery */}
      <div className="flex flex-col-reverse gap-3 md:flex-row md:gap-4 lg:sticky lg:top-24 lg:self-start">
        {gallery.length > 1 && (
          <ul className="flex gap-3 overflow-x-auto md:flex-col" aria-label="Зургууд">
            {gallery.map((m, i) => (
              <li key={m.url}>
                <button
                  type="button"
                  onClick={() => setShown(i)}
                  aria-label={`${i + 1}-р зураг`}
                  aria-current={m === current || undefined}
                  className={cn(
                    "relative block h-24 w-19 shrink-0 overflow-hidden rounded-lg bg-muted ring-offset-2 ring-offset-background transition-opacity hover:opacity-100",
                    m === current ? "ring-2 ring-foreground" : "opacity-70",
                  )}
                >
                  {m.type === "video" ? <span className="flex size-full items-center justify-center text-xs">Видео</span> : <ProductImage src={m.url} alt="" sizes="80px" />}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="relative aspect-4/5 flex-1 overflow-hidden rounded-2xl bg-muted">
          {current?.type === "video" ? (
            <ProductVideo src={current.url} label={current.alt || name} />
          ) : (
            <ProductImage src={current?.url ?? null} alt={current?.alt || name} sizes="(min-width: 1024px) 45vw, 100vw" priority />
          )}
        </div>
      </div>

      {/* Buy box */}
      <div>
        {intro}

        <p className="mt-6 flex items-baseline gap-3">
          <span className="text-2xl font-semibold">{formatMnt(display.priceMnt)}</span>
          {onSale && (
            <>
              <s className="text-muted-foreground">
                <span className="sr-only">Хуучин үнэ </span>
                {formatMnt(display.compareAtMnt!)}
              </s>
              <span className="rounded-full bg-caramel/15 px-2.5 py-0.5 text-xs font-medium text-caramel">{savePct}% хямд</span>
            </>
          )}
        </p>
        <p className="mt-5 leading-relaxed text-muted-foreground">{description}</p>

        {colorNames.length > 0 && (
          <fieldset className="mt-8">
            <legend className="text-sm">
              Өнгө: <span className="text-muted-foreground">{color}</span>
            </legend>
            <div className="mt-3 flex flex-wrap gap-3">
              {colorNames.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setColor(c);
                    setShown(0);
                  }}
                  aria-pressed={c === color}
                  aria-label={c}
                  title={c}
                  className="size-9 rounded-full ring-1 ring-border ring-offset-2 ring-offset-background transition-shadow aria-pressed:ring-2 aria-pressed:ring-foreground"
                  style={{ backgroundColor: colors.find((x) => x.name === c)?.hex ?? "#ccc" }}
                />
              ))}
            </div>
          </fieldset>
        )}

        {sizes.length > 0 && (
          <fieldset className="mt-7" aria-describedby={sizeError ? "size-error" : undefined}>
            <legend className="text-sm">
              Размер:{" "}
              <span className={cn("text-muted-foreground", sizeError && "text-destructive")}>{size ?? (sizeError ? "Размераа сонгоно уу" : "Сонгох")}</span>
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {sizes.map((s) => {
                const v = forColor.find((x) => x.size === s);
                const out = !v || v.stock === 0;
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={out}
                    onClick={() => {
                      setSize(s);
                      setSizeError(false);
                    }}
                    aria-pressed={s === size}
                    aria-label={out ? `${s}, дууссан` : s}
                    className={cn(
                      "h-11 min-w-14 rounded-full border px-4 text-sm transition-colors hover:border-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background disabled:cursor-not-allowed disabled:text-muted-foreground disabled:line-through disabled:hover:border-border",
                      sizeError && "border-destructive/50",
                    )}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
            <p id="size-error" role="alert" className="mt-2 min-h-5 text-sm text-destructive">
              {sizeError ? "Размераа сонгоно уу." : ""}
            </p>
          </fieldset>
        )}

        <div className="mt-8 flex gap-3">
          <div className="flex h-12 items-center rounded-full border">
            <button type="button" aria-label="Тоо хасах" onClick={() => setQty((q) => Math.max(1, q - 1))} className="ml-1 flex size-10 items-center justify-center rounded-full hover:bg-muted disabled:opacity-40" disabled={qty <= 1}>
              <MinusIcon className="size-4" />
            </button>
            <span className="w-8 text-center tabular-nums" aria-live="polite" aria-label={`Тоо ${qty}`}>
              {qty}
            </span>
            <button
              type="button"
              aria-label="Тоо нэмэх"
              onClick={() => setQty((q) => Math.min(q + 1, Math.max(1, Math.min(99, selected?.stock ?? 99))))}
              className="mr-1 flex size-10 items-center justify-center rounded-full hover:bg-muted"
            >
              <PlusIcon className="size-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={addToCart}
            disabled={soldOut || adding}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-6 text-base font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {soldOut ? "Дууссан" : adding ? "Нэмж байна…" : `Сагсанд нэмэх · ${formatMnt(display.priceMnt * qty)}`}
          </button>
          <WishButton productId={productId} name={name} className="size-12 border bg-transparent shadow-none" />
        </div>

        <p className="mt-4 flex items-center gap-2 text-sm">
          <span className={cn("size-2 rounded-full", soldOut ? "bg-destructive" : stock <= LOW_STOCK ? "bg-caramel" : "bg-emerald-600")} />
          {soldOut ? "Дууссан" : stock <= LOW_STOCK ? `Ердөө ${stock} үлдсэн, яараарай` : "Нөөцөд байгаа · Улаанбаатарт 2–3 хоногт хүргэнэ"}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <CompareToggle item={{ id: productId, slug, name, image: media.find((m) => m.type === "image")?.url ?? null }} withLabel className="h-9 px-3.5" />
          <button type="button" onClick={openStylist} className="flex items-center gap-1.5 text-sm underline-offset-4 hover:underline">
            <SparklesIcon className="size-4 text-caramel" /> Энэ барааны талаар стилистээс асуух
          </button>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border text-sm">
          <p className="flex items-center gap-2.5 bg-card p-4">
            <TruckIcon className="size-4 shrink-0 text-caramel" /> {formatMnt(FREE_SHIPPING_THRESHOLD_MNT)}-өөс дээш хүргэлт үнэгүй
          </p>
          <p className="flex items-center gap-2.5 bg-card p-4">
            <RotateCcwIcon className="size-4 shrink-0 text-caramel" /> 14 хоногт буцаах боломжтой
          </p>
        </div>

        {details}
      </div>
    </div>
  );
}

/** HLS (.m3u8) through hls.js where the browser can't play it natively; anything else as a plain video (mp4 fallback). */
function ProductVideo({ src, label }: { src: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || !src.endsWith(".m3u8") || video.canPlayType("application/vnd.apple.mpegurl")) return;
    let destroy = () => {};
    import("hls.js").then(({ default: Hls }) => {
      if (!Hls.isSupported()) {
        video.src = src.replace(/\.m3u8$/, ".mp4");
        return;
      }
      const hls = new Hls();
      hls.loadSource(src);
      hls.attachMedia(video);
      destroy = () => hls.destroy();
    });
    return () => destroy();
  }, [src]);
  const native = !src.endsWith(".m3u8");
  return (
    <video ref={ref} src={native ? src : undefined} aria-label={label} className="size-full object-cover" autoPlay muted loop playsInline controls={false}>
      {!native && <source src={src} type="application/vnd.apple.mpegurl" />}
    </video>
  );
}
