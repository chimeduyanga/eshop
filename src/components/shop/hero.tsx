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
 * the room goes day → night; once it's dark enough the wrapper gets data-night and the copy, buttons and legibility
 * wash flip with a short CSS transition. The reference plays a licensed video we may not copy (ASSUMPTION E2), so
 * the room is drawn (RoomScene) and driven by one CSS variable, --p (0…1). Drop a licensed photo/video in later by
 * replacing <RoomScene />.
 */
export function Hero({ product }: { product?: HeroProduct | null }) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const wrap = wrapRef.current!;
    let target = 0;
    let current = 0;
    let raf = 0;
    const tick = () => {
      current += (target - current) * 0.12; // ease toward the scroll position
      if (Math.abs(target - current) < 0.001) current = target;
      wrap.style.setProperty("--p", current.toFixed(3));
      wrap.toggleAttribute("data-night", current > 0.75);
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
    <div ref={wrapRef} className="group/hero relative -mt-18 h-svh [--p:0] motion-safe:h-[200svh]">
      <section aria-label="Нүүр" className="sticky top-0 flex h-svh min-h-140 overflow-hidden">
        <RoomScene />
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

/** Our own drawing of a warm living room (sofa right of centre, as in the reference shot). Night is --p → 1. */
function RoomScene() {
  const night = { opacity: "calc(var(--p) * 0.78)" };
  const day = { opacity: "calc(1 - var(--p))" };
  const glow = { opacity: "var(--p)" };
  return (
    <svg
      aria-hidden
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 size-full"
    >
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#efe2cf" />
          <stop offset="0.55" stopColor="#e2cbab" />
          <stop offset="1" stopColor="#d2b48e" />
        </linearGradient>
        <linearGradient id="arch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b98d5f" />
          <stop offset="1" stopColor="#8f6440" />
        </linearGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d8bd98" />
          <stop offset="1" stopColor="#caa87d" />
        </linearGradient>
        <linearGradient id="sofa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6efe4" />
          <stop offset="1" stopColor="#e6d9c6" />
        </linearGradient>
        <linearGradient id="wood" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5b3823" />
          <stop offset="0.5" stopColor="#7a4d30" />
          <stop offset="1" stopColor="#53321f" />
        </linearGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff8ea" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff8ea" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="lampGlow">
          <stop offset="0" stopColor="#ffd99a" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#f4b866" stopOpacity="0.35" />
          <stop offset="1" stopColor="#f4b866" stopOpacity="0" />
        </radialGradient>
        <pattern id="jute" width="14" height="10" patternUnits="userSpaceOnUse">
          <rect width="14" height="10" fill="#c39d6f" />
          <path d="M0 5h14M7 0v10" stroke="#b38d60" strokeWidth="2" />
        </pattern>
      </defs>

      {/* Wall, archway, floor */}
      <rect width="1600" height="900" fill="url(#wall)" />
      <path d="M1010 640V250a95 95 0 0 1 190 0v390z" fill="url(#arch)" />
      <path d="M1040 640V262a65 65 0 0 1 130 0v378z" fill="#6f4a2e" opacity="0.55" />
      <rect y="640" width="1600" height="260" fill="url(#floor)" />
      <path d="M380 900 560 700h960l80 200z" fill="url(#jute)" />

      {/* Sunbeam from the left window (fades at dusk) */}
      <path d="M0 40 520 0 900 640 260 900 0 900z" fill="url(#beam)" style={day} />

      {/* Olive branches, top right */}
      <g stroke="#6d6a43" strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M1600 60c-60 40-90 90-110 160M1600 160c-40 10-70 40-90 80" />
      </g>
      <g fill="#7b7a4e">
        {[
          [1540, 110, -30], [1515, 160, 20], [1500, 200, -40], [1560, 80, 35], [1525, 215, 15], [1545, 185, -20],
        ].map(([x, y, r], i) => (
          <ellipse key={i} cx={x} cy={y} rx="16" ry="5" transform={`rotate(${r} ${x} ${y})`} />
        ))}
      </g>

      {/* Sofa */}
      <rect x="700" y="455" width="900" height="150" rx="60" fill="url(#sofa)" />
      <rect x="760" y="420" width="190" height="120" rx="34" fill="#eadbc5" transform="rotate(-6 855 480)" />
      <rect x="930" y="430" width="170" height="110" rx="30" fill="#d9c3a6" transform="rotate(4 1015 485)" />
      <rect x="1330" y="425" width="190" height="120" rx="34" fill="#8d6648" transform="rotate(6 1425 485)" />
      <rect x="660" y="540" width="940" height="140" rx="50" fill="url(#sofa)" />
      <rect x="640" y="500" width="130" height="190" rx="60" fill="#efe5d6" />
      {/* Throw over the arm */}
      <path d="M690 500c40-10 80 0 95 30l-15 190c-40 10-70 5-95-10z" fill="#b7773f" />
      <path d="M700 700v35M715 702v38M730 703v36M745 702v35M760 700v33" stroke="#a5672f" strokeWidth="4" />

      {/* Round walnut table, vase with branches, books */}
      <rect x="950" y="700" width="200" height="150" rx="40" fill="#4d2f1c" />
      <ellipse cx="1050" cy="700" rx="250" ry="46" fill="url(#wood)" />
      <ellipse cx="1050" cy="692" rx="250" ry="40" fill="#7d5134" />
      <rect x="1120" y="650" width="150" height="20" rx="4" fill="#e9e0d0" />
      <rect x="1130" y="632" width="130" height="18" rx="4" fill="#cdbfa8" />
      <ellipse cx="1195" cy="626" rx="38" ry="9" fill="#7a5232" />
      <g stroke="#5f5c3a" strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M1020 610c-20-80-70-140-150-180M1025 605c10-90 40-160 100-210M1030 610c40-60 100-90 180-100M1018 612c-50-40-90-50-150-40" />
      </g>
      <g fill="#78764a">
        {[
          [930, 470, -35], [890, 445, -20], [960, 500, -50], [1060, 470, -70], [1090, 430, -60], [1110, 405, -40],
          [1100, 540, -15], [1150, 520, -10], [1190, 512, 0], [930, 575, 20], [890, 572, 10], [990, 540, -60],
        ].map(([x, y, r], i) => (
          <ellipse key={i} cx={x} cy={y} rx="18" ry="6" transform={`rotate(${r} ${x} ${y})`} />
        ))}
      </g>
      <path d="M990 690c-30-20-30-70 0-90 10-6 15-12 15-22h30c0 10 5 16 15 22 30 20 30 70 0 90z" fill="#d6c4aa" />

      {/* Pleated linen table lamp, right edge */}
      <path d="M1495 380h90l25 95h-140z" fill="#efe6d6" />
      <path d="M1510 380l-10 95M1525 380l-5 95M1540 380v95M1555 380l5 95M1570 380l10 95" stroke="#ddd0bb" strokeWidth="3" />
      <path d="M1515 475c0 40 20 70 25 90h20c5-20 25-50 25-90z" fill="#d7c6ac" />

      {/* Night: the room darkens, the lamp glows */}
      <rect width="1600" height="900" fill="#1c1626" style={night} />
      <circle cx="1540" cy="450" r="380" fill="url(#lampGlow)" style={glow} />
      <path d="M1495 380h90l25 95h-140z" fill="#ffe7b8" style={glow} />
    </svg>
  );
}
