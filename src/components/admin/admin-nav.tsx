"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BoxesIcon, LayoutDashboardIcon, MenuIcon, PackageIcon, ReceiptTextIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Хянах самбар", icon: LayoutDashboardIcon },
  { href: "/admin/products", label: "Бараа", icon: PackageIcon },
  { href: "/admin/orders", label: "Захиалга", icon: ReceiptTextIcon },
  { href: "/admin/inventory", label: "Нөөц", icon: BoxesIcon },
] as const;

/** Plain list; also the Suspense fallback (no active state until the pathname is known). */
export function NavItems({ pathname, onNavigate }: { pathname?: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Админ цэс" className="grid gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === href : pathname?.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              active && "bg-accent font-medium text-foreground",
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminNav() {
  return <NavItems pathname={usePathname()} />;
}

/** Below lg the sidebar collapses into a sheet. */
export function AdminMobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Цэс нээх" className="lg:hidden" />}>
        <MenuIcon className="size-5" />
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-0 p-3">
        <SheetTitle className="px-3 pt-2 pb-4 text-lg">Maison Админ</SheetTitle>
        <NavItems pathname={pathname} onNavigate={() => setOpen(false)} />
        <Link href="/" className="mt-auto rounded-lg px-3 py-2.5 text-sm text-muted-foreground hover:bg-accent">
          Дэлгүүр рүү буцах ↗
        </Link>
      </SheetContent>
    </Sheet>
  );
}
