import Link from "next/link";
import type { ProductCard as Card } from "@/server/catalog";
import { CompareToggle } from "@/components/shop/compare";
import { Price, ProductImage, Stars } from "@/components/shop/product-bits";
import { WishButton } from "@/components/shop/wish-button";
import { cn } from "@/lib/utils";

const LOW_STOCK = 5;

export function ProductCard({ product: p, priority }: { product: Card; priority?: boolean }) {
  const onSale = p.compareAtMnt != null && p.compareAtMnt > p.priceMnt;
  const badge = p.stock === 0 ? "Дууссан" : onSale ? "Хямдрал" : p.tags.includes("new-arrival") ? "Шинэ" : null;
  return (
    <article className="group relative flex flex-col gap-3">
      <div className="relative aspect-4/5 overflow-hidden rounded-2xl bg-muted">
        <ProductImage
          src={p.image}
          alt={p.name}
          priority={priority}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          className="transition-transform duration-500 group-hover:scale-[1.03]"
        />
        {p.hoverImage && (
          <ProductImage
            src={p.hoverImage}
            alt=""
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          />
        )}
        {badge && (
          <span
            className={cn(
              "absolute top-3 left-3 rounded-full px-2.5 py-1 text-[11px] font-medium tracking-wide",
              badge === "Дууссан" ? "bg-foreground/80 text-background" : "bg-background/90 text-foreground",
            )}
          >
            {badge}
          </span>
        )}
        {/* z-10: above the card's stretched link, so these stay separate buttons. */}
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-2 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <WishButton productId={p.id} name={p.name} />
          <CompareToggle item={{ id: p.id, slug: p.slug, name: p.name, image: p.image }} />
        </div>
        {p.stock > 0 && p.stock <= LOW_STOCK && (
          <span className="absolute bottom-3 left-3 rounded-full bg-background/90 px-2.5 py-1 text-[11px] text-caramel">Цөөн үлдсэн</span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-xs tracking-wide text-muted-foreground">{p.categoryName}</p>
        <h3 className="font-heading text-lg leading-snug">
          {/* The stretched link makes the whole card clickable while keeping one accessible link. */}
          <Link href={`/products/${p.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {p.name}
          </Link>
        </h3>
        <Price priceMnt={p.priceMnt} compareAtMnt={p.compareAtMnt} className="text-sm" />
        <div className="flex items-center justify-between gap-2">
          {p.ratingCount > 0 ? <Stars value={p.ratingAvg} count={p.ratingCount} /> : <span />}
          {p.colors.length > 1 && (
            <span className="flex gap-1" aria-label={`${p.colors.length} өнгө`}>
              {p.colors.map((c) => (
                <span key={c.name} className="size-3 rounded-full border border-foreground/10" style={{ backgroundColor: c.hex }} />
              ))}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products, priorityCount = 0 }: { products: Card[]; priorityCount?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < priorityCount} />
      ))}
    </div>
  );
}
