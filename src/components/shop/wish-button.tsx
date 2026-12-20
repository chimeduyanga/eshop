"use client";

import { Suspense } from "react";
import { HeartIcon } from "lucide-react";
import { useShop, useShopState } from "@/components/shop/shop-provider";
import { cn } from "@/lib/utils";

/** Heart toggle. Signed-out visitors are sent to sign-in (the wishlist needs an account). */
export function WishButton({ productId, name, className, withLabel }: { productId: number; name: string; className?: string; withLabel?: boolean }) {
  return (
    <Suspense fallback={<WishView productId={productId} name={name} on={false} className={className} withLabel={withLabel} />}>
      <LiveWish productId={productId} name={name} className={className} withLabel={withLabel} />
    </Suspense>
  );
}

function LiveWish(props: { productId: number; name: string; className?: string; withLabel?: boolean }) {
  const { wishlist } = useShopState();
  return <WishView {...props} on={!!wishlist?.includes(props.productId)} />;
}

function WishView({ productId, name, on, className, withLabel }: { productId: number; name: string; on: boolean; className?: string; withLabel?: boolean }) {
  const { toggleWish } = useShop();
  return (
    <button
      type="button"
      onClick={() => toggleWish(productId)}
      aria-pressed={on}
      aria-label={`${name}: хадгалах`}
      title={on ? "Хадгалснаас хасах" : "Хадгалах"}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full transition-colors",
        withLabel ? "h-12 border px-5 text-sm font-medium hover:bg-muted" : "size-9 bg-background/90 shadow-sm hover:bg-background",
        className,
      )}
    >
      <HeartIcon className={cn("size-4", on && "fill-caramel text-caramel")} />
      {withLabel && (on ? "Хадгалсан" : "Хадгалах")}
    </button>
  );
}
