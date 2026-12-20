import Link from "next/link";
import type { ProductCard as Card } from "@/server/catalog";
import { CompareToggle } from "@/components/shop/compare";
import { StarIcon } from "lucide-react";
import { ProductImage } from "@/components/shop/product-bits";
import { WishButton } from "@/components/shop/wish-button";
import { cn, formatMnt } from "@/lib/utils";

const LOW_STOCK = 5;

// Same anatomy as the reference card: image (badge top-left, heart top-right, compare bottom-left on hover),
// category in small caps, name, ★ rating top-right, price with the old price struck, stock note or colour dots.
export function ProductCard({ product: p, priority }: { product: Card; priority?: boolean }) {
  const onSale = p.compareAtMnt != null && p.compareAtMnt > p.priceMnt;
  const badge = p.stock === 0 ? "Дууссан" : onSale ? "Хямдрал" : p.tags.includes("new-arrival") ? "Шинэ" : null;
  return (
    <article className="group relative">
      <div className="relative aspect-4/5 overflow-hidden rounded-xl bg-muted">
        <ProductImage
          src={p.image}
          alt={p.name}
          priority={priority}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          className="transition-transform duration-700 group-hover:scale-[1.03]"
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
              "absolute top-3 left-3 rounded-full px-2.5 py-1 text-[0.65rem] font-medium tracking-wider uppercase",
              badge === "Дууссан" ? "bg-foreground/80 text-background" : "bg-background/90 text-foreground",
            )}
          >
            {badge}
          </span>
        )}
        {/* z-10: above the card's stretched link, so these stay separate buttons. */}
        <WishButton productId={p.id} name={p.name} className="absolute top-3 right-3 z-10" />
        {/* Hover-reveal on pointer devices, always visible on touch */}
        <CompareToggle
          item={{ id: p.id, slug: p.slug, name: p.name, image: p.image }}
          className="absolute bottom-3 left-3 z-10 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:aria-pressed:opacity-100"
        />
      </div>

      <div className="mt-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.7rem] tracking-wider text-muted-foreground uppercase">{p.categoryName}</p>
          <h3 className="mt-1 line-clamp-2 font-medium sm:truncate">
            {/* The stretched link makes the whole card clickable while keeping one accessible link. */}
            <Link href={`/products/${p.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
              {p.name}
            </Link>
          </h3>
        </div>
        {p.ratingCount > 0 && (
          <p className="mt-0.5 flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <StarIcon className="size-3.5 fill-caramel text-caramel" aria-hidden />
            <span className="sr-only">Үнэлгээ</span>
            {p.ratingAvg.toFixed(1)}
          </p>
        )}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-sm">
        <p className="flex items-baseline gap-2">
          <span className="font-semibold">{formatMnt(p.priceMnt)}</span>
          {onSale && (
            <s className="text-muted-foreground">
              <span className="sr-only">Хуучин үнэ </span>
              {formatMnt(p.compareAtMnt!)}
            </s>
          )}
        </p>
        {p.stock <= LOW_STOCK ? (
          <span className="text-xs text-caramel">{p.stock === 0 ? "Дууссан" : `Ердөө ${p.stock} үлдсэн`}</span>
        ) : (
          p.colors.length > 1 && (
            <span className="flex gap-1" aria-label={`${p.colors.length} өнгө`}>
              {p.colors.map((c) => (
                <span key={c.name} className="size-3 rounded-full ring-1 ring-border" style={{ backgroundColor: c.hex }} />
              ))}
            </span>
          )
        )}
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
