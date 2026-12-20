import type { Metadata } from "next";
import { Eyebrow } from "@/components/shop/section-heading";
import { VisualSearch } from "@/components/shop/visual-search";
import { VISUAL_SEARCH_SLUGS } from "@/lib/visual-search";
import { getProductCardsBySlugs } from "@/server/catalog";

export const metadata: Metadata = { title: "Зургаар хайх" };

export default async function VisualSearchPage() {
  const cards = await getProductCardsBySlugs(VISUAL_SEARCH_SLUGS);
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
      <Eyebrow>Зургаар хайх</Eyebrow>
      <h1 className="mt-3 flex flex-wrap items-center gap-3 font-heading text-4xl font-medium tracking-tight sm:text-5xl">
        Зургаар хайх
        <span className="rounded-full border px-2 py-0.5 font-sans text-[10px] tracking-wide text-muted-foreground uppercase">жишээ</span>
      </h1>
      <p className="mt-3 mb-10 max-w-xl text-muted-foreground">Таалагдсан зургаа үзүүлбэл ижил мэдрэмжтэй бараа олж өгнө.</p>
      <VisualSearch cards={cards} />
    </main>
  );
}
