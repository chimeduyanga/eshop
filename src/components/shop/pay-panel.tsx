"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2Icon, RefreshCwIcon, ShieldCheckIcon, SmartphoneIcon } from "lucide-react";
import type { QpayUrl } from "@/db/schema";
import { cn, formatMnt } from "@/lib/utils";
import { cancelOrder } from "@/server/checkout-actions";

type Props = {
  orderId: number;
  orderNumber: string;
  amountMnt: number;
  holdExpiresAt: string | null;
  qr: React.ReactNode;
  urls: QpayUrl[];
  recipientName: string;
  /** Mock mode only: the invoice to "pay" through /api/dev/mock-pay. */
  mockInvoiceId: string | null;
  /** The invoice is still being created at Verify.MN: refresh until it is there. */
  preparing: boolean;
};

type Status = { orderStatus: string; paymentStatus: string | null };

const POLL_MS = 3_000;

export function PayPanel(p: Props) {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const left = useCountdown(p.holdExpiresAt);
  const done = useRef(false);

  const check = useCallback(async () => {
    try {
      const res = await fetch(`/api/payments/${p.orderId}/status`, { cache: "no-store" });
      if (!res.ok) return null;
      const s = (await res.json()) as Status;
      setStatus(s);
      if (!done.current && s.orderStatus !== "pending" && s.orderStatus !== "cancelled") {
        done.current = true;
        router.replace(`/checkout/success?order=${p.orderId}`);
      } else if (p.preparing && s.paymentStatus !== "creating") {
        router.refresh();
      }
      return s;
    } catch {
      return null;
    }
  }, [p.orderId, p.preparing, router]);

  // Poll every 3 s while the tab is visible (the server throttles Verify.MN calls on its side too).
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      if (timer || document.visibilityState !== "visible") return;
      void check();
      timer = setInterval(check, POLL_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [check]);

  async function manualCheck() {
    setChecking(true);
    setNote(null);
    const s = await check();
    setChecking(false);
    if (s && s.orderStatus === "pending") setNote("Төлбөр хараахан ирээгүй байна. Төлсөн бол хэдэн секунд хүлээнэ үү.");
  }

  async function mockPay(withCallback: boolean) {
    if (!p.mockInvoiceId) return;
    setChecking(true);
    await fetch(`/api/dev/mock-pay/${encodeURIComponent(p.mockInvoiceId)}${withCallback ? "" : "?callback=0"}`, { method: "POST" });
    await check();
    setChecking(false);
  }

  const expired = left !== null && left <= 0;
  const cancelled = status?.orderStatus === "cancelled";

  return (
    <div className="grid gap-8 md:grid-cols-[18rem_1fr] md:items-start">
      <div className="mx-auto w-full max-w-72 space-y-3 text-center">
        <div className={cn("rounded-2xl border bg-white p-4", (expired || cancelled) && "opacity-40")}>{p.qr}</div>
        <p className="text-xs text-muted-foreground">Банкны аппаараа QR кодыг уншуулна уу</p>
      </div>

      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-4 rounded-2xl border bg-card p-5 text-sm">
          <div>
            <dt className="text-muted-foreground">Төлөх дүн</dt>
            <dd className="font-heading text-2xl tabular-nums" data-testid="pay-amount">
              {formatMnt(p.amountMnt)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Захиалга</dt>
            <dd className="font-heading text-2xl">{p.orderNumber}</dd>
          </div>
          <div className="col-span-2" aria-live="polite">
            <dt className="text-muted-foreground">Бараа хадгалагдах хугацаа</dt>
            <dd className={cn("font-medium tabular-nums", expired && "text-destructive")}>
              {cancelled ? "Захиалга цуцлагдсан" : left === null ? "—" : expired ? "Хугацаа дууссан" : formatLeft(left)}
            </dd>
          </div>
        </dl>

        <p className="flex gap-2 rounded-xl bg-muted/60 p-4 text-sm">
          <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-caramel" />
          <span>
            Банкны апп дээр хүлээн авагч <strong>«{p.recipientName}»</strong> гэж харагдана — энэ бол манай төлбөрийн үйлчилгээ үзүүлэгч Verify.MN. Гүйлгээний утга дээр{" "}
            <strong>{p.orderNumber}</strong> гэж бичигдэнэ.
          </span>
        </p>

        {p.urls.length > 0 && (
          <section aria-labelledby="banks-title" className="md:hidden">
            <h2 id="banks-title" className="mb-3 flex items-center gap-2 text-sm font-medium">
              <SmartphoneIcon className="size-4" /> Банкны аппаар нээх
            </h2>
            <ul className="grid grid-cols-2 gap-2">
              {p.urls.map((u) => (
                <li key={u.name}>
                  <a href={u.link} className="flex h-12 items-center gap-2 rounded-xl border px-3 text-sm hover:bg-muted">
                    {u.logo ? (
                      // Bank logos come from Verify.MN (any host); tiny, so next/image buys nothing here.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={u.logo} alt="" className="size-6 rounded" />
                    ) : (
                      <span className="size-6 rounded bg-muted" aria-hidden />
                    )}
                    <span className="truncate">{u.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={manualCheck} disabled={checking} className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            <RefreshCwIcon className={cn("size-4", checking && "animate-spin")} />
            Төлбөр шалгах
          </button>
          {!cancelled && (
            <form
              action={cancelOrder}
              onSubmit={(e) => {
                if (!confirm("Захиалгаа цуцлах уу? Бараа таны сагсанд хэвээр үлдэнэ.")) e.preventDefault();
              }}
            >
              <input type="hidden" name="orderId" value={p.orderId} />
              <button type="submit" className="inline-flex h-11 items-center rounded-full border px-6 text-sm font-medium hover:bg-muted">
                Цуцлах
              </button>
            </form>
          )}
        </div>
        {note && (
          <p role="status" className="text-sm text-muted-foreground">
            {note}
          </p>
        )}
        {(expired || cancelled) && (
          <p role="status" className="text-sm text-muted-foreground">
            Хэрэв та аль хэдийн төлсөн бол санаа зовох хэрэггүй — төлбөр ирмэгц бид захиалгыг сэргээнэ, эсвэл мөнгийг буцаан олгоно.
          </p>
        )}

        {p.mockInvoiceId && (
          <div className="space-y-2 rounded-xl border border-dashed border-caramel/60 p-4 text-sm">
            <p className="flex items-center gap-2 font-medium">
              <CheckCircle2Icon className="size-4 text-caramel" /> Туршилтын горим (mock)
            </p>
            <p className="text-xs text-muted-foreground">Бодит мөнгө шилжихгүй. Verify.MN-ийн callback-ийг гарын үсэгтэйгээр дуурайна.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => mockPay(true)} disabled={checking} className="h-9 rounded-full bg-caramel px-4 text-xs font-medium text-white disabled:opacity-60">
                Туршилтын төлбөр хийх
              </button>
              <button type="button" onClick={() => mockPay(false)} disabled={checking} className="h-9 rounded-full border px-4 text-xs font-medium disabled:opacity-60">
                Callback-гүйгээр төлөх
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function formatLeft(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** ms left until `iso` (null before hydration, so server and client HTML match). */
function useCountdown(iso: string | null) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!iso) return;
    const end = new Date(iso).getTime();
    const tick = () => setLeft(end - Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [iso]);
  return left;
}
