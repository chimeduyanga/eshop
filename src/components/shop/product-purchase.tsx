"use client";

import { useEffect, useRef, useState } from "react";
import { MinusIcon, PlusIcon, ShoppingBagIcon } from "lucide-react";
import { CompareToggle } from "@/components/shop/compare";
import { Price, ProductImage } from "@/components/shop/product-bits";
import { useShop } from "@/components/shop/shop-provider";
import { WishButton } from "@/components/shop/wish-button";
import type { Color } from "@/db/schema";
import { cn } from "@/lib/utils";

type Variant = { id: number; sku: string; color: string | null; size: string | null; priceMnt: number; compareAtMnt: number | null; stock: number };
type Media = { type: "image" | "video"; url: string; alt: string };

const LOW_STOCK = 5;

/** Gallery + options + quantity. Color picks its image; a size must be chosen before adding to the cart. */
export function ProductPurchase({ productId, slug, name, colors, variants, media }: { productId: number; slug: string; name: string; colors: Color[]; variants: Variant[]; media: Media[] }) {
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
    <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
      {/* Gallery */}
      <div className="flex flex-col-reverse gap-3 md:flex-row">
        {gallery.length > 1 && (
          <ul className="flex gap-3 md:flex-col" aria-label="Зургууд">
            {gallery.map((m, i) => (
              <li key={m.url}>
                <button
                  type="button"
                  onClick={() => setShown(i)}
                  aria-label={`${i + 1}-р зураг`}
                  aria-current={m === current || undefined}
                  className={cn("relative block size-16 overflow-hidden rounded-xl border-2 bg-muted md:size-20", m === current ? "border-primary" : "border-transparent")}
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
            <ProductImage src={current?.url ?? null} alt={current?.alt || name} sizes="(min-width: 1024px) 50vw, 100vw" priority />
          )}
        </div>
      </div>

      {/* Options */}
      <div className="space-y-7">
        <Price priceMnt={display.priceMnt} compareAtMnt={display.compareAtMnt} className="text-2xl" />

        {colorNames.length > 0 && (
          <fieldset>
            <legend className="mb-3 text-sm">
              Өнгө: <span className="font-medium">{color}</span>
            </legend>
            <div className="flex flex-wrap gap-2.5">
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
                  className={cn("size-9 rounded-full border-2 p-0.5 transition", c === color ? "border-primary" : "border-transparent hover:border-border")}
                >
                  <span className="block size-full rounded-full border border-foreground/10" style={{ backgroundColor: colors.find((x) => x.name === c)?.hex ?? "#ccc" }} />
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {sizes.length > 0 && (
          <fieldset aria-describedby={sizeError ? "size-error" : undefined}>
            <legend className="mb-3 text-sm">
              Размер{size && <>: <span className="font-medium">{size}</span></>}
            </legend>
            <div className="flex flex-wrap gap-2">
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
                    className={cn(
                      "h-10 min-w-12 rounded-lg border px-3 text-sm transition-colors",
                      s === size ? "border-primary bg-primary text-primary-foreground" : "hover:border-foreground/40",
                      out && "cursor-not-allowed text-muted-foreground line-through opacity-50",
                      sizeError && "border-destructive",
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

        <p className={cn("text-sm", soldOut ? "text-destructive" : stock <= LOW_STOCK ? "text-caramel" : "text-muted-foreground")}>
          {soldOut ? "Дууссан" : stock <= LOW_STOCK ? `Зөвхөн ${stock} ширхэг үлдсэн` : "Нөөцөд байгаа · Улаанбаатарт 2–3 хоногт хүргэнэ"}
        </p>

        <div className="flex gap-3">
          <div className="flex h-12 items-center rounded-full border">
            <button type="button" aria-label="Тоо хасах" onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex size-12 items-center justify-center disabled:opacity-40" disabled={qty <= 1}>
              <MinusIcon className="size-4" />
            </button>
            <span className="w-6 text-center text-sm tabular-nums" aria-live="polite" aria-label={`Тоо ${qty}`}>
              {qty}
            </span>
            <button
              type="button"
              aria-label="Тоо нэмэх"
              onClick={() => setQty((q) => Math.min(q + 1, Math.max(1, Math.min(99, selected?.stock ?? 99))))}
              className="flex size-12 items-center justify-center"
            >
              <PlusIcon className="size-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={addToCart}
            disabled={soldOut || adding}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ShoppingBagIcon className="size-4" />
            {soldOut ? "Дууссан" : adding ? "Нэмж байна…" : "Сагсанд нэмэх"}
          </button>
        </div>
        <div className="flex flex-wrap gap-3">
          <WishButton productId={productId} name={name} withLabel />
          <CompareToggle item={{ id: productId, slug, name, image: media.find((m) => m.type === "image")?.url ?? null }} withLabel />
        </div>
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
