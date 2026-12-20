"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRightIcon, SparklesIcon } from "lucide-react";
import { Eyebrow } from "@/components/shop/section-heading";
import { ProductImage } from "@/components/shop/product-bits";
import { openStylist } from "@/components/shop/stylist";
import { formatMnt } from "@/lib/utils";

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export type HeroProduct = { slug: string; name: string; priceMnt: number; image: string | null };

/**
 * Scroll-scrubbed hero, same behaviour as the reference: the section pins for one extra screen of scrolling while
 * the video plays day → night; once it's dark enough the wrapper gets data-night and the copy, buttons and
 * legibility wash flip with a short CSS transition. The clip is the course video (shared by the teacher with
 * permission); the poster is its first frame, shown alone when motion is reduced.
 */
export function Hero({ product }: { product?: HeroProduct | null }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const wrap = wrapRef.current!;
    const video = videoRef.current!;
    // iOS Safari won't buffer a paused video; a muted play/pause primes it so seeking works.
    video.play().then(() => video.pause(), () => {});
    let target = 0;
    let current = 0;
    let raf = 0;
    const tick = () => {
      current += (target - current) * 0.12; // ease toward the scroll position
      if (Math.abs(target - current) < 0.001) current = target;
      wrap.toggleAttribute("data-night", current > 0.75); // the clip's left wall is dark by ~75%
      if (video.duration) video.currentTime = current * (video.duration - 0.05);
      raf = current === target ? 0 : requestAnimationFrame(tick);
    };
    const onScroll = () => {
      const r = wrap.getBoundingClientRect();
      target = clamp01(-r.top / (r.height - window.innerHeight));
      if (!raf) raf = requestAnimationFrame(tick);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    // -mt-18 slides the hero up under the frosted sticky header; the extra 100svh is the scrub distance.
    <div ref={wrapRef} className="group/hero relative -mt-18 h-svh motion-safe:h-[200svh]">
      <section aria-label="Нүүр" className="sticky top-0 flex h-svh min-h-140 overflow-hidden">
        <video
          ref={videoRef}
          src="/video/hero.mp4"
          poster="/video/hero-poster.webp"
          muted
          playsInline
          preload="auto"
          aria-hidden
          className="absolute inset-0 size-full object-cover object-[65%_center] md:object-left"
        />
        {/* Legibility wash behind the headline: cream by day, dark by night */}
        <div className="absolute inset-0 bg-linear-to-b from-background/95 via-background/70 to-transparent transition-opacity duration-700 group-data-night/hero:opacity-0 md:bg-linear-to-r md:from-background/60 md:via-transparent" />
        <div className="absolute inset-0 bg-linear-to-b from-black/70 via-black/40 to-transparent opacity-0 transition-opacity duration-700 group-data-night/hero:opacity-100 md:bg-linear-to-r md:from-black/55 md:via-black/10" />

        <div className="relative mx-auto flex w-full max-w-7xl items-start px-4 pt-32 transition-colors duration-700 group-data-night/hero:text-background sm:px-6 md:items-center md:pt-18">
          {/* max-w-2xl / text-[4rem]: the Mongolian headline is longer than the reference's, so it gets a little more
              width and a step smaller type to keep the same two-to-three-line block. */}
          <div className="max-w-2xl space-y-8">
            <Eyebrow className="text-current opacity-75">Өвлийн цуглуулга · 2026</Eyebrow>
            <h1 className="font-heading text-[2.75rem] leading-[1.04] font-medium tracking-tight text-balance sm:text-6xl lg:text-[4rem]">
              Өдөр тутмын <em className="font-normal text-caramel">амьдралд</em> зориулсан эд зүйлс.
            </h1>
            <p className="max-w-md text-lg text-pretty opacity-75">
              Тавилга, керамик, нэхмэл, сүлжмэл — удаан сонгож, олон жил хамт амьдрахаар урласан.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/products"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-7 text-sm font-medium text-primary-foreground transition-colors duration-700 hover:bg-primary/90 group-data-night/hero:bg-background group-data-night/hero:text-foreground"
              >
                Цуглуулга үзэх <ArrowRightIcon className="size-4" />
              </Link>
              <button
                type="button"
                onClick={openStylist}
                className="inline-flex h-12 items-center gap-2 rounded-full border bg-background/70 px-6 text-sm font-medium text-foreground backdrop-blur transition-colors hover:bg-background"
              >
                <SparklesIcon className="size-4" /> AI стилистээс асуух
              </button>
            </div>
          </div>
        </div>

        {product && (
          <div className="pointer-events-none absolute inset-x-0 bottom-24 hidden lg:block">
            <div className="mx-auto flex max-w-7xl justify-end px-6">
              <Link
                href={`/products/${product.slug}`}
                className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-card/90 p-2 pr-4 text-foreground shadow-lg shadow-primary/10 backdrop-blur transition-transform hover:-translate-y-0.5"
              >
                <span className="relative size-14 overflow-hidden rounded-xl bg-muted">
                  <ProductImage src={product.image} alt="" sizes="56px" />
                </span>
                <span className="text-sm">
                  <span className="block text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase">Энэ өрөөнд</span>
                  <span className="block font-medium">{product.name}</span>
                  <span className="text-muted-foreground">{formatMnt(product.priceMnt)}</span>
                </span>
                <ArrowRightIcon className="ml-2 size-4" />
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
