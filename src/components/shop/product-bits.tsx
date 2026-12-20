import Image from "next/image";
import { StarIcon } from "lucide-react";
import { cn, formatMnt } from "@/lib/utils";

/** Catalog image (placeholder SVGs now, ImageKit URLs later). SVGs are served unoptimized automatically. */
export function ProductImage({
  src,
  alt,
  sizes,
  priority,
  className,
}: {
  src: string | null;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  if (!src) return <div className={cn("size-full bg-muted", className)} aria-hidden />;
  return <Image src={src} alt={alt} fill sizes={sizes} preload={priority} className={cn("object-cover", className)} />;
}

export function Price({ priceMnt, compareAtMnt, className }: { priceMnt: number; compareAtMnt?: number | null; className?: string }) {
  const onSale = compareAtMnt != null && compareAtMnt > priceMnt;
  return (
    <p className={cn("flex items-baseline gap-2", className)}>
      <span className={cn("font-medium", onSale && "text-caramel")}>{formatMnt(priceMnt)}</span>
      {onSale && (
        <s className="text-sm text-muted-foreground">
          <span className="sr-only">Хуучин үнэ </span>
          {formatMnt(compareAtMnt)}
        </s>
      )}
    </p>
  );
}

export function Stars({ value, count, className }: { value: number; count?: number; className?: string }) {
  const rounded = Math.round(value);
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <span className="flex" aria-label={`5-аас ${value.toFixed(1)} од`} role="img">
        {[1, 2, 3, 4, 5].map((i) => (
          <StarIcon key={i} className={cn("size-3.5", i <= rounded ? "fill-caramel text-caramel" : "text-border")} />
        ))}
      </span>
      {count != null && <span>({count})</span>}
    </span>
  );
}
