import Link from "next/link";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  CameraIcon,
  MessageCircleIcon,
  RotateCcwIcon,
  ScaleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StarIcon,
  TruckIcon,
} from "lucide-react";
import { Hero } from "@/components/shop/hero";
import { LogoMark } from "@/components/shop/logo";
import { ProductImage } from "@/components/shop/product-bits";
import { ProductGrid } from "@/components/shop/product-card";
import { Eyebrow, SectionHeading } from "@/components/shop/section-heading";
import { AskStylistButton } from "@/components/shop/stylist";
import { FREE_SHIPPING_THRESHOLD_MNT, GIFTS_UNDER_MNT } from "@/lib/constants";
import { formatMnt } from "@/lib/utils";
import { getCategories, getFeaturedProducts, getGiftProducts, getProductCardsBySlugs } from "@/server/catalog";

// Layout follows the reference home page section by section; copy is Mongolian and prices are in ₮.
// Sample testimonials are placeholder copy: hidden when SHOW_SAMPLE_CONTENT=false (ASSUMPTION E3, required before launch).
const showSamples = process.env.SHOW_SAMPLE_CONTENT !== "false";

const PERKS = [
  { icon: TruckIcon, title: "Үнэгүй хүргэлт", text: `${formatMnt(FREE_SHIPPING_THRESHOLD_MNT)}-өөс дээш` },
  { icon: ShieldCheckIcon, title: "Аюулгүй төлбөр", text: "QPay · Verify.MN" },
  { icon: RotateCcwIcon, title: "Хялбар буцаалт", text: "14 хоногийн дотор" },
  { icon: SparklesIcon, title: "AI стилист", text: "Юу ч асуугаарай" },
];

const AI_FEATURES = [
  { icon: MessageCircleIcon, title: "Энгийн үгээр асуу", text: "«500 мянга хүртэлх дулаахан бэлэг» гэвэл ямар ч шүүлтүүрээс илүү." },
  { icon: CameraIcon, title: "Зургаар хай", text: "Таалагдсан зүйлийнхээ зургийг оруулбал ижил төрлийн барааг олно." },
  { icon: ScaleIcon, title: "Зэрэгцүүлж харьцуул", text: "4 хүртэл бараа сонгоод аль нь танд тохирохыг тодорхой хэлнэ." },
];

const TESTIMONIALS = [
  { name: "Номин Б.", place: "Хан-Уул", product: "Dune Stoneware Vase", quote: "Зурган дээрхээс ч гоё. Паалангийн зөөлөн толбо нь өглөөний гэрэлд гялалзана." },
  { name: "Тэмүүлэн Г.", place: "Сүхбаатар", product: "Pleated Linen Table Lamp", quote: "Стилистээс 1 сая хүртэлх уншлагын гэрэл асуутал хэдхэн секундэд оллоо. Савлагаа нь ч гоё." },
  { name: "Сарнай Д.", place: "Баянгол", product: "Merino Crew Sweater", quote: "Миний хамгийн зөөлөн цамц. Шаргал өнгийг нь аваад, долоо хоногийн дараа дахиад нэгийг авсан." },
];

export default async function HomePage() {
  const [categories, featured, gifts, [lamp]] = await Promise.all([
    getCategories(),
    getFeaturedProducts(4),
    getGiftProducts(4),
    getProductCardsBySlugs(["pleated-linen-table-lamp"]), // the lamp is in the hero room
  ]);
  return (
    <main className="space-y-24 md:space-y-32">
      {/* Hero + perks: the perks card overlaps the bottom edge of the full-bleed hero */}
      <div>
        <Hero product={lamp ? { slug: lamp.slug, name: lamp.name, priceMnt: lamp.priceMnt, image: lamp.image } : null} />

        {/* gap-px over bg-border draws the dividers at every breakpoint */}
        <section aria-label="Давуу тал" className="relative mx-auto -mt-12 max-w-7xl px-4 sm:px-6">
          <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border shadow-xl shadow-primary/5 md:grid-cols-4">
            {PERKS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex flex-col items-start gap-3 bg-card p-5 sm:flex-row sm:items-center sm:gap-4 md:justify-center md:p-6">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary">
                  <Icon className="size-5" strokeWidth={1.5} />
                </span>
                <span>
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-xs text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Ангилал" title="Ангиллаар үзэх" href="/products" cta="Бүгдийг үзэх" />
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((c, i) => (
            <Link key={c.slug} href={`/categories/${c.slug}`} className="group">
              <div className="relative aspect-square overflow-hidden rounded-xl bg-muted">
                <ProductImage
                  src={c.imageUrl}
                  alt=""
                  priority={i < 2}
                  sizes="(min-width: 1024px) 16vw, (min-width: 640px) 33vw, 50vw"
                  className="transition-transform duration-700 group-hover:scale-105"
                />
              </div>
              <p className="mt-3 font-medium">{c.name}</p>
              <p className="text-xs text-muted-foreground">{c.productCount} бараа</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Онцлох" title="Онцлох цуглуулга" href="/products" cta="Бүх бараа" />
        <div className="mt-10">
          <ProductGrid products={featured} />
        </div>
      </section>

      {/* Promo: the Gift Edit */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid overflow-hidden rounded-3xl bg-secondary md:grid-cols-2">
          <div className="flex flex-col items-start justify-center gap-6 p-8 sm:p-12 lg:p-16">
            <Eyebrow>Баярын бэлэг · Хязгаартай хугацаа</Eyebrow>
            <h2 className="font-heading text-5xl leading-none font-medium tracking-tight lg:text-6xl">
              Бэлгийн <em className="font-normal">сонголт</em>
            </h2>
            <p className="max-w-sm text-pretty text-muted-foreground">
              {formatMnt(GIFTS_UNDER_MNT)}-өөс доош нямбай сонгосон бэлгүүд. {formatMnt(FREE_SHIPPING_THRESHOLD_MNT)}-өөс дээш захиалгад
              хүргэлт үнэгүй.
            </p>
            <Link
              href={`/products?max=${GIFTS_UNDER_MNT}&sort=price-asc`}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-7 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {formatMnt(GIFTS_UNDER_MNT)}-өөс доош бэлэг <ArrowRightIcon className="size-4" />
            </Link>
          </div>
          <div className="relative grid min-h-72 grid-cols-2 gap-px bg-border/40">
            {gifts.slice(0, 4).map((p) => (
              <Link key={p.id} href={`/products/${p.slug}`} className="relative block min-h-36 bg-muted">
                <ProductImage src={p.image} alt={p.name} sizes="(min-width: 768px) 25vw, 50vw" />
              </Link>
            ))}
            <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-1/4 bg-linear-to-r from-secondary md:block" />
          </div>
        </div>
      </section>

      {/* AI stylist teaser */}
      <section id="assistant" className="mx-auto grid max-w-7xl scroll-mt-28 items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-20">
        <div className="space-y-8">
          <Eyebrow>AI стилисттэй танилц</Eyebrow>
          <h2 className="font-heading text-4xl leading-[1.05] font-medium tracking-tight text-balance sm:text-5xl">
            Худалдан авалт, <em className="font-normal text-caramel">жаахан</em> тусламжтай.
          </h2>
          <p className="max-w-md text-lg text-pretty text-muted-foreground">
            Юу хайж байгаагаа өөрийнхөөрөө бичээрэй. Стилист бүх цуглуулгаас хайж, зөвхөн нөөцөд байгаа, төсөвт тань багтах барааг санал
            болгоно.
          </p>
          <ul className="space-y-6">
            {AI_FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full border bg-card">
                  <Icon className="size-5" strokeWidth={1.5} />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
          <AskStylistButton className="h-12 px-7">AI стилистээс асуух</AskStylistButton>
        </div>

        {/* Static preview of the chat widget */}
        <div className="rounded-3xl border bg-card shadow-2xl shadow-primary/10" aria-hidden>
          <div className="flex items-center gap-3 border-b px-5 py-4">
            <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
              <LogoMark className="size-5" />
            </span>
            <span>
              <span className="block text-sm font-medium">Maison стилист</span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="size-1.5 rounded-full bg-emerald-500" /> Онлайн
              </span>
            </span>
          </div>
          <div className="space-y-4 p-5">
            <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
              Эгчдээ бэлэг хэрэгтэй байна, {formatMnt(GIFTS_UNDER_MNT)} хүртэл. Дулаахан зүйлд дуртай.
            </p>
            <div className="max-w-[92%] space-y-3">
              <p className="w-fit rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm">Сайхан санаа! Нөөцөд байгаа, төсөвт багтах сонголтууд:</p>
              <div className="grid grid-cols-2 gap-3">
                {gifts.map((p) => (
                  <Link key={p.id} href={`/products/${p.slug}`} tabIndex={-1} className="group rounded-xl border bg-background p-2 transition-colors hover:border-ring">
                    <span className="relative block aspect-square overflow-hidden rounded-lg bg-muted">
                      <ProductImage src={p.image} alt="" sizes="200px" />
                    </span>
                    <span className="mt-2 block truncate px-1 text-xs font-medium">{p.name}</span>
                    <span className="flex items-center justify-between px-1 pb-1 text-xs text-muted-foreground">
                      {formatMnt(p.priceMnt)}
                      <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
          <div className="m-3 mt-0 flex items-center gap-3 rounded-full border bg-background py-1.5 pr-1.5 pl-4 text-sm text-muted-foreground">
            Бэлэг, төсөв, хэв маягаа бичээрэй…
            <CameraIcon className="ml-auto size-4" />
            <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground">
              <ArrowUpIcon className="size-4" />
            </span>
          </div>
        </div>
      </section>

      {/* Reviews (sample content) */}
      {showSamples && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHeading eyebrow="4.9 дундаж · 2,300+ баталгаажсан сэтгэгдэл" title="Жинхэнэ гэрүүдэд таалагдсан" />
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {TESTIMONIALS.map((r) => (
              <figure key={r.name} className="flex flex-col gap-6 rounded-2xl border bg-card p-7">
                <div className="flex gap-0.5" role="img" aria-label="5-аас 5 од">
                  {Array.from({ length: 5 }, (_, i) => (
                    <StarIcon key={i} className="size-4 fill-caramel text-caramel" />
                  ))}
                </div>
                <blockquote className="font-heading text-xl leading-snug text-pretty">“{r.quote}”</blockquote>
                <figcaption className="mt-auto flex items-center gap-3 text-sm">
                  <span className="grid size-10 place-items-center rounded-full bg-secondary font-medium">{r.name[0]}</span>
                  <span>
                    <span className="block font-medium">{r.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      Баталгаажсан худалдан авагч · {r.product}
                    </span>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
