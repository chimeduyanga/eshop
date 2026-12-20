"use client";

import { useState } from "react";
import Link from "next/link";
import { MenuIcon } from "lucide-react";
import { HeaderSearch } from "@/components/shop/header-search";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { STORE_NAME } from "@/lib/constants";

export type NavLink = { href: string; label: string };

// Reference layout: store name, main links in the serif face, then categories, then account links at the bottom.
export function MobileNav({ links, categories }: { links: NavLink[]; categories: NavLink[] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Цэс нээх" className="md:hidden" />}>
        <MenuIcon className="size-5" />
      </SheetTrigger>
      <SheetContent side="left" className="w-[85vw] gap-6 overflow-y-auto bg-background p-6">
        <SheetTitle className="font-heading text-2xl">{STORE_NAME}</SheetTitle>
        <HeaderSearch onNavigate={close} />
        <nav aria-label="Үндсэн цэс" className="flex flex-col gap-4 font-heading text-xl">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={close}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="border-t pt-5">
          <p className="text-[0.7rem] tracking-wider text-muted-foreground uppercase">Ангилал</p>
          <nav aria-label="Ангилал" className="mt-3 flex flex-col gap-3">
            {categories.map((c) => (
              <Link key={c.href} href={c.href} onClick={close}>
                {c.label}
              </Link>
            ))}
          </nav>
        </div>
        <nav aria-label="Бүртгэл" className="mt-auto flex flex-col gap-3 border-t pt-5 text-muted-foreground">
          <Link href="/account" onClick={close}>
            Миний бүртгэл
          </Link>
          <Link href="/account/orders" onClick={close}>
            Захиалгууд
          </Link>
          <Link href="/wishlist" onClick={close}>
            Хадгалсан бараа
          </Link>
          <Link href="/auth/sign-in" onClick={close}>
            Нэвтрэх / Бүртгүүлэх
          </Link>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
