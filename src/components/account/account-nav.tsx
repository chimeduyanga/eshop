"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeartIcon, LayoutDashboardIcon, LogOutIcon, PackageIcon, UserIcon, type LucideIcon } from "lucide-react";
import { signOut } from "@/lib/auth/client";

type Item = { href: string; label: string; icon: LucideIcon };

const ITEMS: Item[] = [
  { href: "/account", label: "Тойм", icon: UserIcon },
  { href: "/account/orders", label: "Захиалгууд", icon: PackageIcon },
  { href: "/wishlist", label: "Хадгалсан бараа", icon: HeartIcon },
];
const ADMIN: Item = { href: "/admin", label: "Админ", icon: LayoutDashboardIcon };

const link =
  "flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:font-medium aria-[current=page]:text-foreground";

function Links({ items, pathname, disabled }: { items: Item[]; pathname?: string; disabled: boolean }) {
  // Longest matching href wins, so /account doesn't light up on /account/orders.
  const active = pathname
    ? items
        .map((i) => i.href)
        .filter((h) => pathname === h || pathname.startsWith(h + "/"))
        .sort((a, b) => b.length - a.length)[0]
    : undefined;
  return (
    <nav aria-label="Бүртгэлийн цэс" className="-mx-4 flex gap-1 overflow-x-auto px-4 text-sm md:mx-0 md:flex-col md:px-0">
      {items.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-current={href === active ? "page" : undefined} className={link}>
          <Icon className="size-4" />
          {label}
        </Link>
      ))}
      <span className="my-3 hidden border-t md:block" />
      <button type="button" onClick={signOut} disabled={disabled} className={link}>
        <LogOutIcon className="size-4" />
        Гарах
      </button>
    </nav>
  );
}

function ActiveLinks(props: { items: Item[]; disabled: boolean }) {
  return <Links {...props} pathname={usePathname()} />;
}

/** `user` is undefined only in the Suspense fallback while the session loads. */
export function AccountNav({ user }: { user?: { name: string; email: string; role?: string | null } }) {
  const items = user?.role === "admin" ? [...ITEMS, ADMIN] : ITEMS;
  return (
    <aside className="min-w-0 space-y-6 md:sticky md:top-28 md:self-start">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary font-heading text-lg" aria-hidden>
          {user && (user.name || user.email)[0].toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{user?.name || "\u00a0"}</span>
          <span className="block truncate text-xs text-muted-foreground">{user?.email ?? "\u00a0"}</span>
        </span>
      </div>
      <Suspense fallback={<Links items={items} disabled={!user} />}>
        <ActiveLinks items={items} disabled={!user} />
      </Suspense>
    </aside>
  );
}
