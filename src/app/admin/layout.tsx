import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRightIcon } from "lucide-react";
import { AdminMobileNav, AdminNav, NavItems } from "@/components/admin/admin-nav";
import { LogoMark } from "@/components/shop/logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { requireAdmin, type SessionUser } from "@/lib/auth/server";
import { STORE_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: { default: `${STORE_NAME} Админ`, template: `%s · ${STORE_NAME} Админ` },
  robots: { index: false, follow: false },
};

// A layout renders in parallel with its page, so it cannot gate content: every admin page calls requireAdmin() itself.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-svh flex-1">
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r bg-secondary/40 px-3 py-5 lg:flex">
        <Link href="/admin" className="mb-7 flex items-center gap-2.5 px-3">
          <LogoMark className="size-7" />
          <span className="translate-y-[0.09em] font-heading text-xl leading-none">
            {STORE_NAME} <span className="text-muted-foreground italic">Админ</span>
          </span>
        </Link>
        <Suspense fallback={<NavItems />}>
          <AdminNav />
        </Suspense>
        <div className="mt-auto grid gap-3">
          <Link href="/" className="flex h-9 items-center justify-between rounded-lg px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
            Дэлгүүр рүү
            <ArrowUpRightIcon className="size-4" />
          </Link>
          <Suspense fallback={<AdminUser />}>
            <SignedInAdmin />
          </Suspense>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="flex h-12 items-center gap-2 border-b px-3 lg:hidden">
          <Suspense>
            <AdminMobileNav />
          </Suspense>
          <span className="font-heading text-lg">
            {STORE_NAME} <span className="text-muted-foreground italic">Админ</span>
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}

async function SignedInAdmin() {
  return <AdminUser user={await requireAdmin()} />;
}

function AdminUser({ user }: { user?: SessionUser }) {
  const name = user?.name || user?.email || "";
  return (
    <div className="flex items-center gap-2.5 border-t px-3 pt-4">
      <Avatar size="sm">
        <AvatarFallback className="bg-primary text-[11px] text-primary-foreground">
          {name
            .split(/\s+/)
            .map((w) => w[0])
            .slice(0, 2)
            .join("")
            .toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-medium">{name || "\u00a0"}</p>
        <p className="truncate text-xs text-muted-foreground">{user ? "Админ" : "\u00a0"}</p>
      </div>
    </div>
  );
}
