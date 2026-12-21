"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowUpIcon, PackageIcon, SparklesIcon, XIcon } from "lucide-react";
import { useCompare } from "@/components/shop/compare";
import { LogoMark } from "@/components/shop/logo";
import { ProductImage } from "@/components/shop/product-bits";
import { useShop } from "@/components/shop/shop-provider";
import { CHAT_SUGGESTIONS, FREE_CHAT_MESSAGES, MAX_MESSAGE_CHARS, splitNdjson, type ChatEvent, type ChatOrder, type ChatProduct } from "@/lib/ai";
import { STORE_NAME } from "@/lib/constants";
import { cn, formatMnt } from "@/lib/utils";

/* ---------- Open state, shared by every "ask the stylist" button ---------- */

let open = false;
const listeners = new Set<() => void>();
function setOpen(next: boolean) {
  open = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const useStylistOpen = () => useSyncExternalStore(subscribe, () => open, () => false);
export const openStylist = () => setOpen(true);

/* ---------- Visitor event id ---------- */

// With Fingerprint keys the browser asks Fingerprint for a fresh event id per message; the server looks the visitor
// up by it. Without keys (AI_MODE=mock, never in production) a random id kept in localStorage stands in.
const FP_KEY = process.env.NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY;
const FP_REGION = (process.env.NEXT_PUBLIC_FINGERPRINT_REGION || "ap") as "us" | "eu" | "ap";
let agent: Promise<{ get: () => Promise<{ event_id: string }> }> | null = null;

async function eventId(): Promise<string | null> {
  try {
    if (FP_KEY) {
      agent ??= import("@fingerprint/agent").then((fp) => fp.start({ apiKey: FP_KEY, region: FP_REGION }));
      return (await (await agent).get()).event_id;
    }
    const k = "maison:visitor";
    let id = localStorage.getItem(k);
    if (!id || !/^mock_[a-z0-9-]{16,64}$/.test(id)) {
      id = `mock_${crypto.randomUUID()}`;
      localStorage.setItem(k, id);
    }
    return id;
  } catch {
    agent = null; // blocked or offline: try again next time
    return null;
  }
}

/* ---------- Chat ---------- */

type Msg = { id: number; role: "user" | "assistant"; text: string; products?: ChatProduct[]; order?: ChatOrder; failed?: boolean };

const FALLBACK = "Уучлаарай, хариулж чадсангүй. Дахин оролдоно уу.";

export function StylistChat() {
  const isOpen = useStylistOpen();
  const { items: compare } = useCompare();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [credits, setCredits] = useState<number | null>(null);
  const [mode, setMode] = useState<"live" | "mock" | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || credits !== null) return;
    let cancelled = false;
    (async () => {
      const id = await eventId();
      if (!id) return;
      const res = await fetch(`/api/chat?eventId=${encodeURIComponent(id)}`).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (!cancelled && typeof data?.credits === "number") {
        setCredits(data.credits);
        setMode(data.mode);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, credits]);

  async function send(raw: string) {
    const text = raw.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!text || busy || credits === 0) return;
    setInput("");
    setBusy(true);
    const id = (nextId.current += 2);
    const history = [...msgs.filter((m) => m.text && !m.failed).map((m) => ({ role: m.role, content: m.text })), { role: "user" as const, content: text }];
    const patch = (fn: (m: Msg) => Partial<Msg>) => setMsgs((ms) => ms.map((x) => (x.id === id + 1 ? { ...x, ...fn(x) } : x)));
    setMsgs((m) => [...m, { id, role: "user", text }, { id: id + 1, role: "assistant", text: "" }]);

    try {
      const visit = await eventId();
      if (!visit) return patch(() => ({ text: "Таны хөтчийг баталгаажуулж чадсангүй. Зар хаагч ашиглаж байвал энэ сайтад зөвшөөрөөд дахин оролдоно уу.", failed: true }));
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId: visit, messages: history }) });
      const left = res.headers.get("x-credits-left");
      if (left !== null) setCredits(Number(left));
      if (!res.ok || !res.body) {
        const { error } = await res.json().catch(() => ({ error: null }));
        return patch(() => ({ text: error ?? FALLBACK, failed: true }));
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (let r = await reader.read(); !r.done; r = await reader.read()) {
        const { lines, rest } = splitNdjson(buf + r.value);
        buf = rest;
        for (const line of lines) {
          const e = JSON.parse(line) as ChatEvent;
          if (e.type === "text") patch((m) => ({ text: m.text + e.delta }));
          else if (e.type === "products") patch(() => ({ products: e.products }));
          else if (e.type === "order") patch(() => ({ order: e.order }));
        }
      }
    } catch {
      /* network error: the fallback below explains */
    } finally {
      patch((m) => (m.text || m.products || m.order ? {} : { text: FALLBACK, failed: true }));
      setBusy(false);
    }
  }

  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={openStylist}
        aria-label="AI стилистээс асуух"
        aria-expanded={isOpen}
        className={cn(
          "fixed right-4 z-40 flex h-12 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground shadow-lg shadow-foreground/15 transition-all hover:-translate-y-0.5 sm:right-6 sm:px-5",
          compare.length ? "bottom-22" : "bottom-4 sm:bottom-6",
          isOpen && "pointer-events-none scale-90 opacity-0",
        )}
      >
        <SparklesIcon className="size-4" />
        <span className="hidden sm:inline">Стилистээс асуух</span>
      </button>

      <section
        role="dialog"
        aria-label="AI стилист"
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={cn(
          "fixed inset-0 z-50 flex flex-col bg-background transition-all duration-300 sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(40rem,calc(100svh-3rem))] sm:w-[25rem] sm:origin-bottom-right sm:rounded-2xl sm:border sm:shadow-2xl sm:shadow-foreground/15",
          !isOpen && "pointer-events-none translate-y-4 opacity-0 sm:scale-95",
        )}
      >
        <header className="flex items-center gap-3 border-b px-5 py-4">
          <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
            <LogoMark className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-lg leading-tight">{STORE_NAME} стилист</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-1.5 rounded-full", mode === "mock" ? "bg-amber-500" : mode === "live" ? "bg-emerald-600" : "bg-muted-foreground/40")} />
              {mode === "mock" ? "Жишээ горим · AI холбогдоогүй" : mode === "live" ? "AI туслах · каталогийг бүхэлд нь мэднэ" : "AI туслах"}
            </p>
          </div>
          {credits !== null && (
            <span
              title="Өнөөдрийн үнэгүй асуулт (нэг төхөөрөмжөөс)"
              aria-label={`Өнөөдөр ${credits}/${FREE_CHAT_MESSAGES} үнэгүй асуулт үлдсэн`}
              data-testid="stylist-credits-badge"
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium tabular-nums",
                credits === 0 ? "border-destructive/30 bg-destructive/10 text-destructive" : "bg-secondary",
              )}
            >
              <SparklesIcon className="size-3" aria-hidden />
              {credits}/{FREE_CHAT_MESSAGES}
            </span>
          )}
          <button type="button" aria-label="Стилистийг хаах" onClick={close} className="grid size-9 place-items-center rounded-full hover:bg-muted">
            <XIcon className="size-4" />
          </button>
        </header>

        <div ref={listRef} className="flex-1 space-y-5 overflow-y-auto px-5 py-5" aria-live="polite">
          <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-secondary px-4 py-3 text-sm">
            Сайн байна уу! Бараа олох, харьцуулах, хэмжээ сонгох эсвэл захиалгаа шалгахад тусалъя. Юу хайж байна?
          </div>
          {msgs.length === 0 && credits !== 0 && (
            <div className="flex flex-wrap gap-2">
              {CHAT_SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="rounded-full border bg-card px-3 py-1.5 text-xs transition-colors hover:bg-muted">
                  {s}
                </button>
              ))}
            </div>
          )}

          {msgs.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-sm whitespace-pre-line text-primary-foreground">
                {m.text}
              </div>
            ) : (
              <div key={m.id} className="space-y-3" data-testid="stylist-answer">
                {m.products && (
                  <ul className="space-y-2" aria-label="Санал болгосон бараа">
                    {m.products.map((p) => (
                      <ChatProductCard key={p.id} product={p} onNavigate={close} />
                    ))}
                  </ul>
                )}
                {m.order && <ChatOrderCard order={m.order} onNavigate={close} />}
                {m.text ? (
                  <div className={cn("max-w-[85%] rounded-2xl rounded-tl-sm px-4 py-3 text-sm whitespace-pre-line", m.failed ? "bg-destructive/10 text-destructive" : "bg-secondary")}>{m.text}</div>
                ) : (
                  !m.products &&
                  !m.order && (
                    <div className="flex w-fit gap-1 rounded-2xl rounded-tl-sm bg-secondary px-4 py-3.5" role="status" aria-label="Стилист бичиж байна">
                      {[0, 150, 300].map((d) => (
                        <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d}ms` }} />
                      ))}
                    </div>
                  )
                )}
              </div>
            ),
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="border-t p-4"
        >
          <div className="flex items-center gap-2 rounded-full border bg-card py-1 pr-1 pl-4 focus-within:ring-3 focus-within:ring-ring/30">
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={credits === 0 ? "Өнөөдрийн үнэгүй асуулт дууссан" : "Юу хайж байгаагаа бичнэ үү…"}
              disabled={credits === 0}
              maxLength={MAX_MESSAGE_CHARS}
              aria-label="Стилистэд бичих"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              disabled={busy || !input.trim() || credits === 0}
              aria-label="Илгээх"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
            >
              <ArrowUpIcon className="size-4" />
            </button>
          </div>
          <p className="mt-2 text-center text-[0.7rem] text-muted-foreground" data-testid="stylist-credits">
            {credits !== null && `Өнөөдөр ${credits} үнэгүй асуулт үлдсэн · `}AI алдаа гаргаж болно.
          </p>
        </form>
      </section>
    </>
  );
}

function ChatProductCard({ product: p, onNavigate }: { product: ChatProduct; onNavigate: () => void }) {
  const { add } = useShop();
  const [adding, setAdding] = useState(false);
  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-2 pr-3">
      <Link href={`/products/${p.slug}`} onClick={onNavigate} className="relative h-17.5 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
        <ProductImage src={p.image} alt="" sizes="56px" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={`/products/${p.slug}`} onClick={onNavigate} className="block truncate text-sm font-medium hover:underline">
          {p.name}
        </Link>
        <p className="text-xs text-muted-foreground">
          {formatMnt(p.priceMnt)}
          {p.ratingCount > 0 && ` · ★ ${p.ratingAvg.toFixed(1)}`}
        </p>
      </div>
      {p.quickAddVariantId ? (
        <button
          type="button"
          disabled={adding}
          onClick={async () => {
            setAdding(true);
            await add(p.quickAddVariantId!, 1, {
              variantId: p.quickAddVariantId!,
              productId: p.id,
              slug: p.slug,
              name: p.name,
              image: p.image,
              options: null,
              priceMnt: p.priceMnt,
              compareAtMnt: null,
              stock: p.stock,
              available: true,
            });
            setAdding(false);
          }}
          className="h-8 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-50"
        >
          {adding ? "…" : "Нэмэх"}
        </button>
      ) : (
        <Link href={`/products/${p.slug}`} onClick={onNavigate} className="h-8 rounded-full border px-3 text-xs leading-8 font-medium hover:bg-muted">
          {p.stock === 0 ? "Дууссан" : "Сонгох"}
        </Link>
      )}
    </li>
  );
}

function ChatOrderCard({ order, onNavigate }: { order: ChatOrder; onNavigate: () => void }) {
  return (
    <Link href={`/account/orders/${order.id}`} onClick={onNavigate} className="flex items-center gap-3 rounded-xl border bg-card p-3 text-sm transition-colors hover:bg-muted">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary">
        <PackageIcon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{order.number}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {order.statusLabel}
          {order.trackingNumber && ` · ${order.carrier ?? ""} ${order.trackingNumber}`}
        </span>
      </span>
      <span className="text-xs underline underline-offset-4">Дэлгэрэнгүй</span>
    </Link>
  );
}

/** Opens the stylist from anywhere (home teaser, account page, search). */
export function AskStylistButton({ className, children = "Стилистээс асуух" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button type="button" onClick={openStylist} className={cn("inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground", className)}>
      <SparklesIcon className="size-4" /> {children}
    </button>
  );
}
