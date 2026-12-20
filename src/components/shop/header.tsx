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

// Same layout as the reference header: logo, four text links (md+), search (lg+), three icon buttons.
const NAV: NavLink[] = [
  { href: "/products", label: "Бүх бараа" },
  { href: "/products?sort=newest", label: "Шинэ бараа" },
  { href: `/products?max=${GIFTS_UNDER_MNT}`, label: "350 мянгаас доош бэлэг" },
  { href: "/compare", label: "Харьцуулах" },
];

const iconLink = "relative inline-flex size-9 items-center justify-center rounded-full transition-colors hover:bg-muted [&_svg]:size-5";

export async function Header() {
  const categories = await getCategories();
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-18 w-full max-w-7xl items-center gap-6 px-4 sm:px-6">
        <MobileNav links={NAV} categories={categories.map((c) => ({ href: `/categories/${c.slug}`, label: c.name }))} />
        <Logo className="shrink-0" />
        <nav aria-label="Үндсэн цэс" className="hidden gap-7 text-sm md:flex">
          {NAV.map((l) => (
            <Link key={l.href} href={l.href} className="whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <HeaderSearch className="ml-auto hidden w-64 lg:block xl:w-72" />
        <div className="ml-auto flex items-center gap-0.5 lg:ml-0">
          <Link href="/wishlist" aria-label="Хадгалсан бараа" className={`${iconLink} hidden sm:inline-flex`}>
            <HeartIcon />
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
  return <AccountLink signedIn={user ? user.name || user.email : false} />;
}

/** `null` = session not known yet (streaming fallback). Signed out: a plain icon to sign in, as in the reference. */
function AccountLink({ signedIn }: { signedIn: string | false | null }) {
  if (signedIn === false) {
    return (
      <Link href="/auth/sign-in" aria-label="Нэвтрэх" className={iconLink}>
        <UserIcon />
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
        <UserIcon />
      )}
    </Link>
  );
}
