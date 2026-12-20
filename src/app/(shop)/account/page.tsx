import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { MapPinIcon, SparklesIcon } from "lucide-react";
import { DeleteAccountDialog, ProfileForm } from "@/components/account/account-forms";
import { AddressLines, OrderCard } from "@/components/account/order-bits";
import { SectionHeading } from "@/components/shop/section-heading";
import { AskStylistButton } from "@/components/shop/stylist";
import { requireUser } from "@/lib/auth/server";
import { formatDate } from "@/lib/utils";
import { lastAddress, listOrdersForUser } from "@/server/orders";
import AccountLoading from "./loading";

export const metadata: Metadata = { title: "Миний бүртгэл" };

const card = "rounded-2xl border bg-card p-5 sm:p-6";
const cardTitle = "font-heading text-xl font-medium";

export default function AccountPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const user = await requireUser("/account");
  const [orders, address] = await Promise.all([listOrdersForUser(user.id, 2), lastAddress(user.id)]);
  const firstName = (user.name || "").trim().split(/\s+/).at(-1) || "та";
  return (
    <div className="space-y-12">
      <div className="space-y-2">
        <SectionHeading as="h1" eyebrow="Миний бүртгэл" title={`Сайн байна уу, ${firstName}`} />
        <p className="text-sm text-muted-foreground">{formatDate(user.createdAt)}-с хойш гишүүн</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section className={card} aria-labelledby="profile-title">
          <h2 id="profile-title" className={cardTitle}>
            Профайл
          </h2>
          <div className="mt-5">
            <ProfileForm name={user.name} email={user.email} />
          </div>
        </section>
        <section className={card} aria-labelledby="address-title">
          <div className="flex items-center justify-between">
            <h2 id="address-title" className={cardTitle}>
              Хүргэлтийн хаяг
            </h2>
            <MapPinIcon className="size-4 text-caramel" />
          </div>
          {address ? (
            <>
              <p className="mt-5 text-sm font-medium">
                {address.name} · {address.phone}
              </p>
              <AddressLines address={address} />
              <p className="mt-5 border-t pt-4 text-xs leading-5 text-muted-foreground">Сүүлийн захиалгаас авсан. Төлбөр төлөхдөө өөр хаяг оруулж болно.</p>
            </>
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">Хаяг алга. Захиалга өгөхөд оруулсан хаяг энд харагдана.</p>
          )}
        </section>
      </div>

      <section className="space-y-5" aria-labelledby="recent-title">
        <div className="flex items-end justify-between gap-4">
          <h2 id="recent-title" className="font-heading text-2xl font-medium">
            Сүүлийн захиалгууд
          </h2>
          <Link href="/account/orders" className="shrink-0 whitespace-nowrap text-sm font-medium underline-offset-4 hover:underline">
            Бүгдийг харах
          </Link>
        </div>
        <div className="space-y-3">
          {orders.length === 0 && (
            <p className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">
              Одоогоор захиалга алга.{" "}
              <Link href="/products" className="font-medium text-foreground underline underline-offset-4">
                Дэлгүүр үзэх
              </Link>
            </p>
          )}
          {orders.map((o) => (
            <OrderCard key={o.id} order={o} />
          ))}
        </div>
      </section>

      <section className="space-y-5" aria-labelledby="ai-title">
        <div>
          <h2 id="ai-title" className="font-heading text-2xl font-medium">
            AI зөвлөхтэй хийсэн яриа
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Стилисттэй хийсэн яриа серверт хадгалагддаггүй — хуудсыг шинэчлэхэд арилна.</p>
        </div>
        {/* Conversations are not stored (privacy by default); the block stays as in the reference design. */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed p-6">
          <p className="flex items-center gap-3 text-sm text-muted-foreground">
            <SparklesIcon className="size-4 shrink-0 text-caramel" /> Хадгалсан яриа алга.
          </p>
          <AskStylistButton className="h-9 px-4" />
        </div>
      </section>

      <section className="rounded-2xl border border-destructive/30 p-5 sm:p-6" aria-labelledby="delete-title">
        <h2 id="delete-title" className="font-heading text-xl font-medium">
          Бүртгэл устгах
        </h2>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          Профайл, сагс, хадгалсан бараа, сэтгэгдлүүд бүрмөсөн устна. Өмнөх захиалгууд нягтлан бодох бүртгэлд хадгалагдах боловч танай бүртгэлтэй холбоогүй болно.
        </p>
        <div className="mt-5">
          <DeleteAccountDialog />
        </div>
      </section>
    </div>
  );
}
