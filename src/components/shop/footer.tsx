import Link from "next/link";
import { Logo } from "@/components/shop/logo";
import { GIFTS_UNDER_MNT, STORE_NAME } from "@/lib/constants";

// Same columns as the reference footer (Shop / Account / Help), Mongolian labels and ₮.
const COLUMNS = [
  {
    title: "Дэлгүүр",
    links: [
      { href: "/products", label: "Бүх бараа" },
      { href: "/products?sort=newest", label: "Шинэ бараа" },
      { href: `/products?max=${GIFTS_UNDER_MNT}`, label: "350 мянгаас доош бэлэг" },
      { href: "/search/visual", label: "Зургаар хайх" },
    ],
  },
  {
    title: "Бүртгэл",
    links: [
      { href: "/account", label: "Миний бүртгэл" },
      { href: "/account/orders", label: "Захиалгууд" },
      { href: "/wishlist", label: "Хадгалсан бараа" },
      { href: "/cart", label: "Сагс" },
    ],
  },
  {
    title: "Тусламж",
    links: [
      { href: "/legal/shipping-returns", label: "Хүргэлт ба буцаалт" },
      { href: "/legal/terms", label: "Үйлчилгээний нөхцөл" },
      { href: "/legal/privacy", label: "Нууцлалын бодлого" },
    ],
  },
];

// `dark` scopes the dark theme tokens to the footer, so it stays espresso (globals.css).
export function Footer() {
  return (
    <footer className="dark mt-24 border-t bg-background text-foreground">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">Тавилга, керамик, нэхмэл, сүлжмэл — удаан сонгож, олон жил хамт амьдрахаар урласан.</p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title} className="space-y-4 text-sm">
            <p className="font-medium">{col.title}</p>
            <ul className="space-y-2.5 text-muted-foreground">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="transition-colors hover:text-foreground">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:px-6">
          <p>
            © {COPYRIGHT_YEAR} {STORE_NAME}. Бүх эрх хуулиар хамгаалагдсан.
          </p>
          <p>Аюулгүй төлбөр: QPay (Verify.MN) · Үнэ төгрөгөөр</p>
        </div>
      </div>
    </footer>
  );
}

// A fixed year keeps the footer in the static shell (new Date() would make it request-time). Update yearly or at launch.
const COPYRIGHT_YEAR = 2026;
