"use client";

import { useState } from "react";
import { SparklesIcon } from "lucide-react";
import { formatMnt } from "@/lib/utils";

type P = { name: string; priceMnt: number; ratingAvg: number; ratingCount: number; stock: number; categoryName: string; highlights: string[] };

// MOCK "AI summary" (ASSUMPTION E1, like the reference repo): a deterministic summary built in the browser from the
// table's own data, with a short typing effect. No model is called and nothing leaves the page.
function summarize(ps: P[]) {
  const cheapest = ps.reduce((a, b) => (b.priceMnt < a.priceMnt ? b : a));
  const priciest = ps.reduce((a, b) => (b.priceMnt > a.priceMnt ? b : a));
  const rated = ps.filter((p) => p.ratingCount > 0);
  const best = rated.length ? rated.reduce((a, b) => (b.ratingAvg > a.ratingAvg || (b.ratingAvg === a.ratingAvg && b.ratingCount > a.ratingCount) ? b : a)) : null;
  const low = ps.filter((p) => p.stock > 0 && p.stock <= 5);
  const sameCategory = new Set(ps.map((p) => p.categoryName)).size === 1;

  const parts = [
    sameCategory
      ? `Бүгд “${ps[0].categoryName}” ангиллын бараа тул шууд орлох сонголтууд юм.`
      : `Эдгээр нь өөр өөр ангиллын бараа (${[...new Set(ps.map((p) => p.categoryName))].join(", ")}) тул нэг нь нөгөөгөө орлохгүй — хамтад нь иж бүрдэл болгож болно.`,
    `Хамгийн хямд нь ${cheapest.name} (${formatMnt(cheapest.priceMnt)}), хамгийн үнэтэй нь ${priciest.name} (${formatMnt(priciest.priceMnt)}); зөрүү ${formatMnt(priciest.priceMnt - cheapest.priceMnt)}.`,
    best ? `Худалдан авагчид ${best.name}-г хамгийн өндөр үнэлсэн (${best.ratingAvg.toFixed(1)}★, ${best.ratingCount} сэтгэгдэл).` : "",
    best?.highlights[0] ? `Онцлог нь: ${best.highlights[0].toLowerCase()}.` : "",
    low.length ? `${low.map((p) => p.name).join(", ")} цөөн үлдсэн тул шийдвэрээ удаахгүй гаргаарай.` : "",
  ];
  return parts.filter(Boolean).join(" ");
}

export function CompareSummary({ products }: { products: P[] }) {
  const [text, setText] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);

  function run() {
    const full = summarize(products);
    setTyping(true);
    setText("");
    let i = 0;
    const tick = () => {
      i = Math.min(full.length, i + 4);
      setText(full.slice(0, i));
      if (i < full.length) setTimeout(tick, 12);
      else setTyping(false);
    };
    setTimeout(tick, 350);
  }

  return (
    <section aria-labelledby="ai-summary" className="rounded-2xl bg-secondary p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ai-summary" className="flex items-center gap-2 font-heading text-xl">
          <SparklesIcon className="size-5 text-caramel" /> AI дүгнэлт
          <span className="rounded-full border px-2 py-0.5 font-sans text-[10px] tracking-wide text-muted-foreground uppercase">жишээ</span>
        </h2>
        {text === null && (
          <button type="button" onClick={run} className="h-9 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground">
            Дүгнэлт гаргах
          </button>
        )}
      </div>
      {text !== null && (
        <p className="mt-3 max-w-3xl text-sm leading-relaxed" aria-live="polite" aria-busy={typing}>
          {text}
          {typing && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-foreground/60 align-middle" />}
        </p>
      )}
    </section>
  );
}
