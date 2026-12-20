import Link from "next/link";
import { ShieldCheckIcon } from "lucide-react";
import { Logo } from "@/components/shop/logo";
import { GIFTS_UNDER_MNT, STORE_NAME, STORE_TAGLINE } from "@/lib/constants";
import { getCategories } from "@/server/catalog";

export async function Footer() {
  const categories = await getCategories();
  const columns = [
    {
      title: "Дэлгүүр",
      links: [{ href: "/products", label: "Бүх бараа" }, ...categories.map((c) => ({ href: `/categories/${c.slug}`, label: c.name }))],
    },
    {
      title: "Тусламж",
      links: [
        { href: "/products?sort=newest", label: "Шинэ бараа" },
        { href: `/products?max=${GIFTS_UNDER_MNT}`, label: "Бэлгийн санаа" },
        { href: "/account", label: "Миний захиалга" },
        { href: "/legal/shipping-returns", label: "Хүргэлт ба буцаалт" },
      ],
    },
  ];
  const legal = [
    { href: "/legal/terms", label: "Үйлчилгээний нөхцөл" },
    { href: "/legal/privacy", label: "Нууцлалын бодлого" },
  ];
  return (
    // Always-espresso footer: the `dark` class scopes the dark tokens (globals.css).
    <footer className="dark mt-24 bg-background text-foreground">
      <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">{STORE_TAGLINE}. Улаанбаатар хотод 2–3 хоногт хүргэнэ.</p>
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="mb-4 text-xs tracking-[0.2em] text-muted-foreground uppercase">{col.title}</h2>
            <ul className="space-y-2.5 text-sm">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-foreground/85 transition-colors hover:text-foreground">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <p>© {COPYRIGHT_YEAR} {STORE_NAME}. Бүх эрх хуулиар хамгаалагдсан.</p>
            {legal.map((l) => (
              <Link key={l.href} href={l.href} className="underline-offset-4 hover:text-foreground hover:underline">
                {l.label}
              </Link>
            ))}
          </div>
          <p className="flex items-center gap-2">
            <ShieldCheckIcon className="size-4 text-caramel" />
            Аюулгүй төлбөр: QPay (Verify.MN)
          </p>
        </div>
      </div>
    </footer>
  );
}

// A fixed year keeps the footer in the static shell (new Date() would make it request-time). Update yearly or at launch.
const COPYRIGHT_YEAR = 2026;
