"use client";

import { useEffect, useRef, useState } from "react";
import { ImageUpIcon, RefreshCwIcon, ScanSearchIcon } from "lucide-react";
import { ProductCard } from "@/components/shop/product-card";
import { EXAMPLES, UPLOAD_ANALYSIS, type Analysis } from "@/lib/visual-search";
import type { ProductCard as Card } from "@/server/catalog";

// MOCK visual search (ASSUMPTION E1): the photo never leaves the browser; results come from src/lib/visual-search.ts.

export function VisualSearch({ cards }: { cards: Card[] }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const objectUrl = useRef<string | null>(null);
  const [image, setImage] = useState<string>();
  const [analysis, setAnalysis] = useState<Analysis>();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  const start = (src: string, result: Analysis) => {
    setError(null);
    setImage(src);
    setAnalysis(undefined);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAnalysis(result), 1800);
  };
  const fromFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Зөвхөн зураг (JPG, PNG, WEBP) оруулна уу.");
    if (file.size > 10 * 1024 * 1024) return setError("Зураг 10 MB-аас ихгүй байх ёстой.");
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(file);
    start(objectUrl.current, UPLOAD_ANALYSIS);
  };

  if (!image) {
    return (
      <div className="space-y-10">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            fromFile(e.dataTransfer.files[0]);
          }}
          data-dragging={dragging || undefined}
          className="flex cursor-pointer flex-col items-center rounded-3xl border-2 border-dashed bg-card px-6 py-16 text-center transition-colors hover:border-foreground/30 data-dragging:border-caramel data-dragging:bg-secondary sm:py-24"
        >
          <span className="grid size-16 place-items-center rounded-full bg-secondary">
            <ImageUpIcon className="size-6" />
          </span>
          <span className="mt-5 font-heading text-2xl">Зургаа энд чирж оруулна уу</span>
          <span className="mt-2 max-w-sm text-sm text-muted-foreground">Таалагдсан өрөө, кафед харсан эд зүйл, дэлгэцийн зураг — манай цуглуулгаас хамгийн ойролцоог нь олно.</span>
          <span className="mt-6 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground">Зураг сонгох</span>
          <span className="mt-3 text-xs text-muted-foreground">JPG, PNG, WEBP · 10 MB хүртэл · зураг таны төхөөрөмжөөс гарахгүй</span>
          <input type="file" accept="image/*" aria-label="Зураг сонгох" className="sr-only" onChange={(e) => fromFile(e.target.files?.[0])} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <div>
          <p className="text-sm text-muted-foreground">Эсвэл жишээ зураг туршаад үзээрэй</p>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:gap-5">
            {EXAMPLES.map((ex) => (
              <button key={ex.src} type="button" onClick={() => start(ex.src, ex.analysis)} className="group text-left">
                <span className="relative block aspect-4/3 overflow-hidden rounded-xl bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local placeholder SVG */}
                  <img src={ex.src} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                </span>
                <span className="mt-2 block text-sm">{ex.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const matches = analysis?.matches.flatMap(([slug, score]) => {
    const product = cards.find((c) => c.slug === slug);
    return product ? [{ product, score }] : [];
  });

  return (
    <div className="grid gap-10 lg:grid-cols-[22rem_1fr] lg:gap-14">
      <div className="space-y-5 lg:sticky lg:top-28 lg:self-start">
        <div className="relative aspect-4/3 overflow-hidden rounded-2xl bg-muted lg:aspect-4/5">
          {/* eslint-disable-next-line @next/next/no-img-element -- blob: URL of the shopper's own file */}
          <img src={image} alt="Таны зураг" className="size-full object-cover" />
          {!analysis && (
            <div className="absolute inset-0 bg-foreground/20">
              <div className="absolute inset-x-0 h-1/3 animate-[scan_1.8s_ease-in-out_infinite] bg-linear-to-b from-transparent via-background/50 to-transparent" />
            </div>
          )}
        </div>
        <div aria-live="polite">
          {analysis ? (
            <>
              <p className="text-xs tracking-wider text-muted-foreground uppercase">Зурагт юу байна</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {analysis.attributes.map((a) => (
                  <span key={a} className="rounded-full bg-secondary px-3 py-1.5 text-xs">
                    {a}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm">
              <ScanSearchIcon className="size-4 animate-pulse text-caramel" /> Өнгө, материал, хэлбэрийг шинжилж байна…
            </p>
          )}
        </div>
        <button
          type="button"
          className="inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm hover:bg-muted"
          onClick={() => {
            clearTimeout(timer.current);
            setImage(undefined);
          }}
        >
          <RefreshCwIcon className="size-4" /> Өөр зураг турших
        </button>
      </div>

      <div>
        <h2 className="font-heading text-3xl">{matches ? `${matches.length} ойролцоо бараа` : "Ойролцоо бараа хайж байна…"}</h2>
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 xl:grid-cols-3">
          {matches
            ? matches.map(({ product, score }) => (
                <div key={product.slug} className="space-y-2">
                  <p className="text-xs font-medium text-caramel">{score}% төстэй</p>
                  <ProductCard product={product} />
                </div>
              ))
            : Array.from({ length: 3 }, (_, i) => <div key={i} className="aspect-4/5 animate-pulse rounded-xl bg-muted" />)}
        </div>
      </div>
    </div>
  );
}
