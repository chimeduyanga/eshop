import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { XCircleIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/server";
import { orderNumber } from "@/lib/utils";
import { getOrderForUser, parseOrderId } from "@/server/orders";

export const metadata: Metadata = { title: "Захиалга цуцлагдлаа", robots: { index: false } };

export default function CancelPage({ searchParams }: PageProps<"/checkout/cancel">) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-16 text-center sm:px-6">
      <Suspense fallback={<Skeleton className="mx-auto h-64 w-full rounded-2xl" />}>
        <Cancelled searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Cancelled({ searchParams }: { searchParams: PageProps<"/checkout/cancel">["searchParams"] }) {
  const raw = String((await searchParams).order ?? "");
  const user = await requireUser("/cart");
  const id = parseOrderId(raw);
  const order = id ? await getOrderForUser(id, user.id) : null;
  const stillPending = order?.status === "pending";

  return (
    <div className="space-y-5">
      <XCircleIcon className="mx-auto size-12 text-muted-foreground" />
      <h1 className="font-heading text-4xl font-medium tracking-tight">{stillPending ? "Төлбөр хийгдээгүй байна" : "Захиалга цуцлагдлаа"}</h1>
      <p className="text-muted-foreground">
        {order ? `${orderNumber(order.id)}: ` : ""}
        {stillPending
          ? "QPay нэхэмжлэх үүсгэж чадсангүй. Хэсэг хүлээгээд дахин оролдоно уу."
          : "Төлбөр төлөгдөөгүй тул бараа хадгалагдахаа больсон. Бараа таны сагсанд хэвээр байгаа тул хүссэн үедээ дахин захиалж болно."}
      </p>
      <p className="text-sm text-muted-foreground">Хэрэв та аль хэдийн төлсөн бол төлбөр ирмэгц захиалгыг сэргээнэ, эсвэл мөнгийг буцаан олгоно.</p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link href="/cart" className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Сагс руу буцах
        </Link>
        <Link href="/products" className="inline-flex h-11 items-center rounded-full border px-6 text-sm font-medium hover:bg-muted">
          Дэлгүүр хэсэх
        </Link>
      </div>
    </div>
  );
}
