import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TriangleAlertIcon } from "lucide-react";
import { Eyebrow } from "@/components/shop/section-heading";
import { isLegalSlug, LEGAL_DOCS, LEGAL_SLUGS } from "@/lib/legal";
import { cn, formatDate } from "@/lib/utils";

export function generateStaticParams() {
  return LEGAL_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/legal/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (!isLegalSlug(slug)) return {};
  const doc = LEGAL_DOCS[slug];
  return { title: doc.title, description: doc.description, alternates: { canonical: `/legal/${slug}` } };
}

/** `[...]` marks a draft placeholder to confirm with a lawyer; render it highlighted. */
function Text({ children }: { children: string }) {
  return children.split(/(\[[^\]]+\])/).map((part, i) =>
    part.startsWith("[") ? (
      <mark key={i} className="rounded bg-caramel/15 px-1 text-foreground">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

// params are awaited inside <Suspense>: when the "products" tag is revalidated (the footer lists categories), the
// shell is regenerated without params, and awaiting them outside a boundary fails that regeneration.
export default function LegalPage({ params }: PageProps<"/legal/[slug]">) {
  return (
    <Suspense fallback={<main className="mx-auto min-h-[70vh] w-full max-w-7xl px-4 py-12 sm:px-6" />}>
      <Legal params={params} />
    </Suspense>
  );
}

async function Legal({ params }: Pick<PageProps<"/legal/[slug]">, "params">) {
  const { slug } = await params;
  if (!isLegalSlug(slug)) notFound();
  const doc = LEGAL_DOCS[slug];
  return (
    <main className="mx-auto grid w-full max-w-7xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[220px_1fr]">
      <nav aria-label="Хууль, журам" className="lg:sticky lg:top-24 lg:self-start">
        <ul className="flex gap-2 overflow-x-auto text-sm lg:flex-col lg:gap-1">
          {LEGAL_SLUGS.map((s) => (
            <li key={s} className="shrink-0">
              <Link
                href={`/legal/${s}`}
                aria-current={s === slug ? "page" : undefined}
                className={cn("block rounded-full px-4 py-2 transition-colors hover:bg-muted lg:rounded-lg", s === slug ? "bg-muted font-medium" : "text-muted-foreground")}
              >
                {LEGAL_DOCS[s].title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <article className="max-w-3xl min-w-0">
        <Eyebrow>Хууль, журам</Eyebrow>
        <h1 className="mt-3 font-heading text-4xl font-medium tracking-tight md:text-5xl">{doc.title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">Сүүлд шинэчилсэн: {formatDate(doc.updated)}</p>

        <div role="note" className="mt-8 flex gap-3 rounded-xl border border-caramel/40 bg-caramel/10 p-4 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-caramel" />
          <p>
            <strong>Ноорог — хуульчаар хянуулах.</strong> Энэ бичвэр хуульчийн хяналт хийгдээгүй ноорог юм. <mark className="rounded bg-caramel/15 px-1">[Хаалтанд]</mark> буй хэсгийг нээлтээс өмнө баталгаажуулж, бөглөнө.
          </p>
        </div>

        <div className="mt-10 space-y-10">
          {doc.sections.map((sec) => (
            <section key={sec.title} className="space-y-3">
              <h2 className="font-heading text-xl font-medium">{sec.title}</h2>
              {sec.blocks.map((b, i) =>
                typeof b === "string" ? (
                  <p key={i} className="leading-relaxed text-foreground/85">
                    <Text>{b}</Text>
                  </p>
                ) : (
                  <ul key={i} className="list-disc space-y-2 pl-5 leading-relaxed text-foreground/85 marker:text-caramel">
                    {b.list.map((li) => (
                      <li key={li}>
                        <Text>{li}</Text>
                      </li>
                    ))}
                  </ul>
                ),
              )}
            </section>
          ))}
        </div>
      </article>
    </main>
  );
}
