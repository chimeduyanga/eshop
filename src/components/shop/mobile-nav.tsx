"use client";

import { useState } from "react";
import Link from "next/link";
import { MenuIcon } from "lucide-react";
import { HeaderSearch } from "@/components/shop/header-search";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

export type NavLink = { href: string; label: string };

export function MobileNav({ links }: { links: NavLink[] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Цэс нээх" className="xl:hidden" />}>
        <MenuIcon className="size-5" />
      </SheetTrigger>
      <SheetContent side="left" className="w-[85vw] gap-0 bg-background p-0">
        <SheetTitle className="px-5 pt-5 pb-3 text-lg">Цэс</SheetTitle>
        <div className="px-5 pb-4">
          <HeaderSearch onNavigate={close} />
        </div>
        <nav aria-label="Үндсэн цэс" className="flex flex-col border-t px-2 py-2">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={close} className="rounded-lg px-3 py-3 font-heading text-lg hover:bg-muted">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t px-2 py-3 text-sm">
          <Link href="/account" onClick={close} className="rounded-lg px-3 py-2.5 hover:bg-muted">
            Миний бүртгэл
          </Link>
          <Link href="/auth/sign-in" onClick={close} className="rounded-lg px-3 py-2.5 hover:bg-muted">
            Нэвтрэх / Бүртгүүлэх
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
