import Link from "next/link";
import { ArrowRightIcon, GemIcon, LeafIcon, QrCodeIcon, TruckIcon } from "lucide-react";
import { Hero } from "@/components/shop/hero";
import { AskStylistButton } from "@/components/shop/stylist";
import { ProductImage, Stars } from "@/components/shop/product-bits";
import { ProductGrid } from "@/components/shop/product-card";
import { Eyebrow, SectionHeading } from "@/components/shop/section-heading";
import { FREE_SHIPPING_THRESHOLD_MNT, GIFTS_UNDER_MNT } from "@/lib/constants";
import { formatMnt } from "@/lib/utils";
import { getCategories, getFeaturedProducts, getGiftProducts } from "@/server/catalog";

// Sample testimonials are placeholder copy: hidden when SHOW_SAMPLE_CONTENT=false (ASSUMPTION E3, required before launch).
const showSamples = process.env.SHOW_SAMPLE_CONTENT !== "false";

const BENEFITS = [
  { icon: TruckIcon, title: "Үнэгүй хүргэлт", body: `${formatMnt(FREE_SHIPPING_THRESHOLD_MNT)}-өөс дээш захиалгад, Улаанбаатар дотор.` },
  { icon: GemIcon, title: "Удаан эдэлгээтэй", body: "Олон жил хэрэглэхээр урласан, нямбай сонгосон эд зүйлс." },
  { icon: LeafIcon, title: "Байгалийн материал", body: "Ноос, маалинга, мод, шавар — илүүдэлгүй, энгийн." },
  { icon: QrCodeIcon, title: "QPay-аар төлнө", body: "Банкны аппаараа QR уншуулаад шууд төлнө. eBarimt олгоно." },
];

const TESTIMONIALS = [
  { quote: "Ваар нь зурган дээрхээс ч гоё. Савлагаа нь хүртэл бэлэг шиг санагдсан.", name: "Номин Б.", rating: 5 },
  { quote: "Мериносын цамц маш зөөлөн, хэлбэрээ алдахгүй байна. Дахиад өөр өнгийг нь авна.", name: "Тэмүүлэн Г.", rating: 5 },
  { quote: "Маргааш нь л хүргээд өгсөн. Жолооч нь их эелдэг байсан.", name: "Сарнай Д.", rating: 4 },
];

export default async function HomePage() {
  const [categories, featured, gifts] = await Promise.all([getCategories(), getFeaturedProducts(4), getGiftProducts(4)]);
  return (
    <main className="-mt-16">
      <Hero />

      {/* Benefits */}
      <section aria-label="Давуу тал" className="border-b bg-card">
        <ul className="mx-auto grid w-full max-w-7xl grid-cols-2 gap-x-6 gap-y-8 px-4 py-12 sm:px-6 lg:grid-cols-4">
          {BENEFITS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex flex-col gap-2">
              <Icon className="size-5 text-caramel" />
              <h2 className="font-heading text-lg">{title}</h2>
              <p className="text-sm text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-24 px-4 pt-20 sm:px-6">
        {/* Categories */}
        <section className="space-y-8">
          <SectionHeading eyebrow="Ангиллаар" title="Гэрийнхээ өрөө бүрт" href="/products" cta="Бүгдийг үзэх" />
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {categories.map((c, i) => (
              <li key={c.slug}>
                <Link href={`/categories/${c.slug}`} className="group relative block aspect-4/3 overflow-hidden rounded-2xl bg-muted md:aspect-4/5">
                  <ProductImage src={c.imageUrl} alt="" sizes="(min-width: 768px) 33vw, 50vw" priority={i < 3} className="transition-transform duration-500 group-hover:scale-[1.04]" />
                  <span className="absolute inset-0 bg-linear-to-t from-black/50 via-black/5 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4 text-white md:p-6">
                    <span>
                      <span className="block font-heading text-xl md:text-2xl">{c.name}</span>
                      <span className="text-xs text-white/80">{c.productCount} бараа</span>
                    </span>
                    <ArrowRightIcon className="size-5 shrink-0 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Featured */}
        <section className="space-y-8">
          <SectionHeading eyebrow="Онцлох" title="Хамгийн их таалагдсан" href="/products?sort=rating" cta="Бүгдийг үзэх" />
          <ProductGrid products={featured} />
        </section>

        {/* Gift Edit */}
        <section className="grid gap-10 rounded-3xl bg-secondary p-6 md:p-10 lg:grid-cols-[1fr_2fr] lg:items-center">
          <div className="space-y-4">
            <Eyebrow>Бэлгийн сонголт</Eyebrow>
            <h2 className="font-heading text-3xl font-medium tracking-tight md:text-4xl">{formatMnt(GIFTS_UNDER_MNT)}-өөс доош бэлэг</h2>
            <p className="text-sm text-muted-foreground">Ойр дотны хүмүүстээ өдөр бүр хэрэглэх, удаан эдлэх жижиг тансаглал.</p>
            <Link href={`/products?max=${GIFTS_UNDER_MNT}&sort=price-asc`} className="group inline-flex items-center gap-1.5 text-sm font-medium">
              Бүх бэлэг
              <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {gifts.map((p) => (
              <Link key={p.id} href={`/products/${p.slug}`} className="group space-y-2">
                <span className="relative block aspect-4/5 overflow-hidden rounded-xl bg-muted">
                  <ProductImage src={p.image} alt={p.name} sizes="(min-width: 768px) 16vw, 45vw" className="transition-transform duration-500 group-hover:scale-[1.04]" />
                </span>
                <span className="block text-sm leading-snug">{p.name}</span>
                <span className="block text-sm font-medium">{formatMnt(p.priceMnt)}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Stylist teaser */}
        <section className="dark overflow-hidden rounded-3xl bg-background text-foreground">
          <div className="grid gap-8 p-8 md:grid-cols-[1.2fr_1fr] md:items-center md:p-14">
            <div className="space-y-4">
              <Eyebrow>AI стилист</Eyebrow>
              <h2 className="font-heading text-3xl font-medium tracking-tight md:text-4xl">Өрөөндөө юу тохирохыг асуугаарай</h2>
              <p className="max-w-md text-sm text-muted-foreground">
                Өрөөнийхөө өнгө, хэмжээ, төсвөө хэлбэл манай стилист каталогоос тохирох бараа санал болгоно. Монгол хэлээр.
              </p>
              <AskStylistButton>AI стилистээс асуух</AskStylistButton>
            </div>
            <div className="space-y-3 rounded-2xl bg-card p-5 text-sm" aria-hidden>
              <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-primary-foreground">
                Зочны өрөөндөө дулаахан гэрэл хэрэгтэй байна, 1 сая хүртэл.
              </p>
              <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-sm bg-secondary px-4 py-2.5">
                Маалинган бүрхүүлтэй ширээний гэрэл 2700K дулаан туяатай — буйдангийн хажууд яг тохирно.
              </p>
            </div>
          </div>
        </section>

        {/* Testimonials (sample content) */}
        {showSamples && (
          <section className="space-y-8">
            <SectionHeading eyebrow="Сэтгэгдэл" title="Хэрэглэгчид юу гэж байна" />
            <ul className="grid gap-4 md:grid-cols-3">
              {TESTIMONIALS.map((t) => (
                <li key={t.name} className="flex flex-col gap-4 rounded-2xl border bg-card p-6">
                  <Stars value={t.rating} />
                  <blockquote className="font-heading text-lg leading-relaxed italic">“{t.quote}”</blockquote>
                  <p className="mt-auto text-sm text-muted-foreground">— {t.name}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
