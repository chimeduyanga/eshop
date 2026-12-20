import { Suspense } from "react";
import Link from "next/link";
import { HeartIcon, UserIcon } from "lucide-react";
import { CartButton } from "@/components/shop/cart-ui";
import { Logo } from "@/components/shop/logo";
import { HeaderSearch } from "@/components/shop/header-search";
import { MobileNav, type NavLink } from "@/components/shop/mobile-nav";
import { getUser } from "@/lib/auth/server";
import { GIFTS_UNDER_MNT } from "@/lib/constants";
import { getCategories } from "@/server/catalog";

const iconLink = "relative inline-flex size-9 items-center justify-center rounded-full transition-colors hover:bg-muted";

export async function Header() {
  const categories = await getCategories();
  const links: NavLink[] = [
    { href: "/products", label: "Бүх бараа" },
    ...categories.map((c) => ({ href: `/categories/${c.slug}`, label: c.name })),
    { href: `/products?max=${GIFTS_UNDER_MNT}`, label: "Бэлэг" },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-lg supports-backdrop-filter:bg-background/65">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-4 sm:px-6">
        <MobileNav links={links} />
        <Logo className="shrink-0" />
        <nav aria-label="Үндсэн цэс" className="ml-4 hidden items-center xl:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-full px-2.5 py-1.5 text-sm whitespace-nowrap text-foreground/80 transition-colors hover:bg-muted hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <HeaderSearch className="mr-1 hidden w-52 md:block 2xl:w-64" />
          <Link href="/wishlist" aria-label="Хадгалсан бараа" className={`${iconLink} hidden sm:inline-flex`}>
            <HeartIcon className="size-5" />
          </Link>
          <Suspense fallback={<AccountLink signedIn={null} />}>
            <SessionAccountLink />
          </Suspense>
          <CartButton />

        </div>
      </div>
    </header>
  );
}

async function SessionAccountLink() {
  const user = await getUser();
  return <AccountLink signedIn={user ? (user.name || user.email) : false} />;
}

/** `null` = session not known yet (streaming fallback). */
function AccountLink({ signedIn }: { signedIn: string | false | null }) {
  if (signedIn === false) {
    return (
      <Link href="/auth/sign-in" className="inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors hover:bg-muted">
        <UserIcon className="size-4" />
        Нэвтрэх
      </Link>
    );
  }
  return (
    <Link href="/account" aria-label={signedIn ? `Миний бүртгэл (${signedIn})` : "Миний бүртгэл"} className={iconLink}>
      {signedIn ? (
        <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
          {signedIn.trim().charAt(0).toUpperCase()}
        </span>
      ) : (
        <UserIcon className="size-5" />
      )}
    </Link>
  );
}
