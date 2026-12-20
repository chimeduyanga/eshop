"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { GIFTS_UNDER_MNT } from "@/lib/constants";
import { formatMnt } from "@/lib/utils";

// Scroll-driven "day → night" hero (200svh, sticky stage). The reference uses a licensed video, which we may not copy
// (ASSUMPTION E2): this drawn room stands in until real footage exists. Scrolling sets one CSS variable, --p (0…1);
// every layer derives from it in CSS. With prefers-reduced-motion the room stays at dusk and nothing animates.
export function Hero() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const travel = r.height - window.innerHeight;
      const p = travel > 0 ? Math.min(1, Math.max(0, -r.top / travel)) : 0;
      el.style.setProperty("--p", p.toFixed(3));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <section ref={root} aria-label="Нүүр" className="relative h-[200svh] [--p:0] motion-reduce:h-auto motion-reduce:[--p:0.55]">
      <div className="sticky top-0 h-svh overflow-hidden motion-reduce:relative">
        {/* Sky: day and night layers cross-fade. */}
        <div className="absolute inset-0 bg-linear-to-b from-[#f4e7d3] via-[#ecd6b8] to-[#e3c59f]" />
        <div className="absolute inset-0 bg-linear-to-b from-[#1d1a2e] via-[#2c2436] to-[#4a3426]" style={{ opacity: "var(--p)" }} />
        {/* Sun sets, moon rises. */}
        <div
          className="absolute left-[68%] size-28 rounded-full bg-[#fff3d6] blur-[1px] md:size-40"
          style={{ top: "calc(14% + var(--p) * 45%)", opacity: "calc(1 - var(--p) * 1.4)", boxShadow: "0 0 120px 40px rgb(255 226 170 / .55)" }}
        />
        <div
          className="absolute left-[22%] size-16 rounded-full bg-[#f2eee6] md:size-20"
          style={{ top: "calc(40% - var(--p) * 28%)", opacity: "calc(var(--p) * 1.4 - .4)", boxShadow: "0 0 60px 10px rgb(240 236 225 / .35)" }}
        />
        {/* Room: floor, window, sofa, lamp. The lamp glows as night falls. */}
        <div className="absolute inset-x-0 bottom-0 h-[34%] bg-[#c8a47e]" style={{ filter: "brightness(calc(1 - var(--p) * .55))" }} />
        <div className="absolute bottom-[34%] left-1/2 h-[12%] w-[min(70vw,44rem)] -translate-x-1/2 rounded-t-[3rem] bg-[#8a5a3b] md:right-[26%] md:left-auto md:w-[30rem] md:translate-x-0" style={{ filter: "brightness(calc(1 - var(--p) * .5))" }} />
        <div className="absolute bottom-[30%] left-1/2 h-[9%] w-[min(78vw,50rem)] -translate-x-1/2 rounded-2xl bg-[#6e4630] md:right-[24%] md:left-auto md:w-[34rem] md:translate-x-0" style={{ filter: "brightness(calc(1 - var(--p) * .5))" }} />
        <div className="absolute right-[12%] bottom-[34%] h-[30%] w-1.5 bg-[#3d2c22] md:right-[16%]" />
        <div className="absolute right-[calc(12%-2.5rem)] bottom-[62%] h-16 w-24 bg-[#efe3cc] [clip-path:polygon(18%_0,82%_0,100%_100%,0_100%)] md:right-[calc(16%-2.5rem)]" />
        <div
          className="pointer-events-none absolute right-[calc(12%-12rem)] bottom-[20%] size-[28rem] rounded-full bg-[radial-gradient(circle,rgb(255_214_150/.75),transparent_65%)] md:right-[calc(16%-12rem)]"
          style={{ opacity: "var(--p)" }}
        />
        <div className="absolute inset-0 bg-linear-to-t from-black/55 via-black/10 to-transparent md:bg-linear-to-r md:from-black/30 md:via-transparent" />

        {/* Copy */}
        <div className="relative mx-auto flex h-full w-full max-w-7xl flex-col justify-end px-4 pb-[14svh] sm:px-6 md:justify-center md:pb-0">
          <p className="mb-4 text-xs tracking-[0.3em] text-white/85 uppercase" style={{ textShadow: "0 1px 8px rgb(0 0 0 / .3)" }}>
            Өвлийн цуглуулга
          </p>
          <h1 className="max-w-2xl font-heading text-5xl leading-[1.05] font-medium text-white italic md:text-7xl" style={{ textShadow: "0 2px 24px rgb(0 0 0 / .25)" }}>
            Өрөө бүрт дулаан, үнэ цэнэтэй зүйлс
          </h1>
          <p className="mt-5 max-w-md text-base text-white/90" style={{ textShadow: "0 1px 12px rgb(0 0 0 / .35)" }}>
            Өглөөний нарнаас үдшийн гэрэл хүртэл таны гэрт ая тух нэмэх гар урлал, нэхмэл, гэрэлтүүлэг.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/products" className="group inline-flex h-11 items-center gap-2 rounded-full bg-background px-6 text-sm font-medium text-foreground transition hover:bg-background/90">
              Дэлгүүр хэсэх
              <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              href={`/products?max=${GIFTS_UNDER_MNT}`}
              className="inline-flex h-11 items-center rounded-full border border-white/50 px-6 text-sm font-medium text-white backdrop-blur-sm transition hover:bg-white/10"
            >
              {formatMnt(GIFTS_UNDER_MNT)}-өөс доош бэлэг
            </Link>
          </div>
        </div>
        <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[11px] tracking-[0.25em] text-white/70 uppercase motion-reduce:hidden" style={{ opacity: "calc(1 - var(--p) * 3)" }}>
          Доош гүйлгэнэ үү
        </p>
      </div>
    </section>
  );
}
