import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SparklesIcon } from "lucide-react";
import { ReviewDialog } from "@/components/account/account-forms";
import { ProductGrid } from "@/components/shop/product-card";
import { Stars } from "@/components/shop/product-bits";
import { ProductPurchase } from "@/components/shop/product-purchase";
import { SectionHeading } from "@/components/shop/section-heading";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { getUser } from "@/lib/auth/server";
import { OG_IMAGE, STORE_NAME } from "@/lib/constants";
import { reviewSummary } from "@/lib/review";
import { formatDate } from "@/lib/utils";
import { getProduct, getProductSlugs, type ProductDetail } from "@/server/catalog";
import { canReview, myReview } from "@/server/reviews";

export async function generateStaticParams() {
  return (await getProductSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const data = await getProduct((await params).slug);
  if (!data) return {};
  const { product } = data;
  const description = product.seoDescription ?? product.description.slice(0, 160);
  return {
    title: product.seoTitle ?? product.name,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      type: "website",
      siteName: STORE_NAME,
      title: product.name,
      description,
      images: data.media
        .filter((m) => m.type === "image" && !/\.svg(\?|$)/i.test(m.url))
        .slice(0, 1)
        .map((m) => m.url)
        .concat(OG_IMAGE.url)
        .slice(0, 1),
    },
  };
}

export default function ProductPage({ params }: PageProps<"/products/[slug]">) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <Suspense fallback={<ProductSkeleton />}>
        <Product params={params} />
      </Suspense>
    </main>
  );
}

async function Product({ params }: Pick<PageProps<"/products/[slug]">, "params">) {
  const data = await getProduct((await params).slug);
  if (!data) notFound();
  const { product, category, variants, media, related } = data;

  const intro = (
    <>
      <p className="text-xs tracking-[0.25em] text-muted-foreground uppercase">{category.name}</p>
      <h1 className="mt-3 font-heading text-4xl leading-tight tracking-tight sm:text-5xl">{product.name}</h1>
      {product.ratingCount > 0 && (
        <a href="#reviews" className="mt-4 flex w-fit items-center gap-2 text-sm">
          <Stars value={product.ratingAvg} />
          <span className="font-medium">{product.ratingAvg.toFixed(1)}</span>
          <span className="text-muted-foreground underline-offset-4 hover:underline">{product.ratingCount} сэтгэгдэл</span>
        </a>
      )}
    </>
  );

  const details = (
    <Accordion defaultValue={["details"]} className="mt-8">
      {product.highlights.length > 0 && (
        <AccordionItem value="details">
          <AccordionTrigger className="text-base">Дэлгэрэнгүй</AccordionTrigger>
          <AccordionContent>
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              {product.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </AccordionContent>
        </AccordionItem>
      )}
      <AccordionItem value="specs">
            <AccordionTrigger className="text-base">Үзүүлэлт</AccordionTrigger>
            <AccordionContent>
              <dl className="divide-y text-sm">
                {product.specs.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[8rem_1fr] gap-4 py-2.5">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="shipping">
            <AccordionTrigger className="text-base">Хүргэлт ба буцаалт</AccordionTrigger>
            <AccordionContent className="space-y-2 text-muted-foreground">
              <p>Улаанбаатар хот дотор манай жолооч хүргэнэ: стандарт 2–3 хоног (7,000₮), шуурхай тухайн өдөртөө (15,000₮). 300,000₮-өөс дээш захиалгад стандарт хүргэлт үнэгүй.</p>
              <p>Ашиглаагүй, сав баглаа нь бүрэн барааг буцаах боломжтой. Нөхцөлийг{" "}
                <Link href="/legal/shipping-returns" className="text-foreground underline underline-offset-4">
                  хүргэлт ба буцаалтын хуудаснаас
                </Link>{" "}
                үзнэ үү.
              </p>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="payment">
            <AccordionTrigger className="text-base">Төлбөр</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">
              <p>QPay-аар (Verify.MN) банкны аппаараа QR уншуулж төлнө. Үнэд НӨАТ багтсан; төлбөр баталгаажмагц eBarimt олгоно.</p>
            </AccordionContent>
          </AccordionItem>
    </Accordion>
  );

  return (
    <div>
      <nav aria-label="Байршил" className="mb-8 text-xs text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/products" className="hover:text-foreground">Дэлгүүр</Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={`/categories/${category.slug}`} className="hover:text-foreground">{category.name}</Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-foreground">{product.name}</li>
        </ol>
      </nav>

      <ProductPurchase
        productId={product.id}
        slug={product.slug}
        name={product.name}
        colors={product.colors}
        variants={variants}
        media={media}
        intro={intro}
        description={product.description}
        details={details}
      />

      <div className="mt-28">
        <Reviews data={data} />
      </div>

      {related.length > 0 && (
        <section className="mt-28">
          <SectionHeading eyebrow="Танд таалагдаж магадгүй" title="Хамт сайхан зохицоно" href={`/categories/${category.slug}`} cta={`Бусад ${category.name.toLowerCase()}`} />
          <div className="mt-10">
            <ProductGrid products={related} />
          </div>
        </section>
      )}
    </div>
  );
}

function Reviews({ data }: { data: ProductDetail }) {
  const { product, reviews, distribution } = data;
  const count = (r: number) => distribution.find((d) => d.rating === r)?.n ?? 0;
  const summary = reviewSummary(product.ratingAvg, product.ratingCount, distribution, reviews.map((r) => r.title));
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="grid scroll-mt-24 gap-10 lg:grid-cols-[18rem_1fr]">
      <div className="space-y-4">
        <h2 id="reviews-title" className="font-heading text-3xl font-medium tracking-tight">Сэтгэгдэл</h2>
        {product.ratingCount > 0 ? (
          <>
            <p className="flex items-baseline gap-2">
              <span className="font-heading text-5xl">{product.ratingAvg.toFixed(1)}</span>
              <span className="text-sm text-muted-foreground">/ 5 · {product.ratingCount} сэтгэгдэл</span>
            </p>
            <ul className="space-y-1.5 text-xs">
              {[5, 4, 3, 2, 1].map((r) => (
                <li key={r} className="flex items-center gap-2">
                  <span className="w-6 text-muted-foreground">{r}★</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-caramel" style={{ width: `${(count(r) / product.ratingCount) * 100}%` }} />
                  </span>
                  <span className="w-5 text-right text-muted-foreground tabular-nums">{count(r)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Одоогоор сэтгэгдэл алга.</p>
        )}
        <Suspense fallback={<ReviewHint />}>
          <WriteReview productId={product.id} name={product.name} image={data.media.find((m) => m.type === "image")?.url} slug={product.slug} />
        </Suspense>
      </div>
      <div className="space-y-6">
      {summary && (
        <div className="rounded-2xl bg-secondary p-5" aria-labelledby="review-summary-title">
          <p id="review-summary-title" className="flex items-center gap-2 text-sm font-medium">
            <SparklesIcon className="size-4 text-caramel" /> AI дүгнэлт
            <span className="rounded-full border px-2 py-0.5 text-[10px] font-normal tracking-wide text-muted-foreground uppercase">жишээ</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed">{summary}</p>
        </div>
      )}
      <ul className="divide-y">
        {reviews.map((r) => (
          <li key={r.id} className="space-y-2 py-6 first:pt-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Stars value={r.rating} />
              <span className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</span>
            </div>
            <h3 className="font-medium">{r.title}</h3>
            <p className="text-sm text-muted-foreground">{r.body}</p>
            <p className="text-xs">— {r.authorName}</p>
          </li>
        ))}
      </ul>
      </div>
    </section>
  );
}

const ReviewHint = () => <p className="text-xs text-muted-foreground">Зөвхөн хүргэгдсэн захиалгатай худалдан авагч сэтгэгдэл бичих боломжтой.</p>;

/** Per-user part of a cached page: its own Suspense boundary, so the product itself stays prerendered. */
async function WriteReview({ productId, name, image, slug }: { productId: number; name: string; image?: string; slug: string }) {
  const user = await getUser();
  if (!user)
    return (
      <p className="text-xs text-muted-foreground">
        Худалдан авсан бол{" "}
        <Link href={`/auth/sign-in?next=${encodeURIComponent(`/products/${slug}#reviews`)}`} className="font-medium text-foreground underline underline-offset-4">
          нэвтэрч
        </Link>{" "}
        сэтгэгдэл бичээрэй.
      </p>
    );
  if (!(await canReview(db, user.id, productId))) return <ReviewHint />;
  return <ReviewDialog product={{ id: productId, name, image }} existing={await myReview(db, user.id, productId)} triggerClassName="h-10 px-5" />;
}

function ProductSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr]" aria-busy aria-label="Ачаалж байна">
      <Skeleton className="aspect-4/5 w-full rounded-2xl" />
      <div className="space-y-4">
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full rounded-full" />
      </div>
    </div>
  );
}
