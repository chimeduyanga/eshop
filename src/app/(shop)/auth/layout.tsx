import type { Metadata } from "next";
import { ShoppingBagIcon } from "lucide-react";
import { LogoMark } from "@/components/shop/logo";

export const metadata: Metadata = { robots: { index: false, follow: true } };

export default function AuthLayout({ children }: LayoutProps<"/auth">) {
  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-10 px-4 py-8 sm:px-6 md:py-12 lg:grid-cols-2 lg:gap-16">
      {/* Placeholder art until real brand photography exists (ASSUMPTION E2). */}
      <div className="relative hidden min-h-[40rem] overflow-hidden rounded-2xl bg-linear-to-br from-secondary via-muted to-caramel/40 lg:block">
        <LogoMark className="absolute top-1/2 left-1/2 size-40 -translate-x-1/2 -translate-y-2/3 text-caramel/40" />
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-primary/70 to-transparent p-10 pt-32 text-primary-foreground">
          <p className="max-w-sm font-heading text-3xl leading-tight italic">“Цөөн боловч сайн зүйлсээр амьдралаа дүүргэ.”</p>
        </div>
      </div>
      <div className="flex flex-col justify-center lg:py-10">
        <div className="mx-auto w-full max-w-sm">
          {children}
          <p className="mt-8 flex gap-3 rounded-xl bg-secondary p-4 text-xs leading-5 text-muted-foreground">
            <ShoppingBagIcon className="mt-0.5 size-4 shrink-0 text-caramel" />
            Төлбөр төлөхийн тулд бүртгэлтэй байх шаардлагатай. Сагсанд байгаа бараа нэвтэрсний дараа ч хэвээр үлдэнэ.
          </p>
        </div>
      </div>
    </div>
  );
}
