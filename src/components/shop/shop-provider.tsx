"use client";

import { createContext, use, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cartTotals, type CartLine, type ShopState } from "@/lib/cart";
import { addToCart, toggleWishlist, updateCartLine } from "@/server/shop-actions";

// The visitor's state (sign-in, cart, wishlist) arrives as a promise created by the server layout, so the
// static shell never waits for cookies: only components that read it (`useShopState`, behind <Suspense>) stream in.
//
// Mutations are optimistic: the UI changes at once, the server's answer replaces it, a failure rolls it back.
// Ordering: every state carries `at`, the server time it was read. We show whichever is newer — the latest
// server render or the latest local result — so a late response can never overwrite fresher data, whatever
// order renders and action responses arrive in. An optimistic state keeps the `at` it was derived from.

type Ctx = {
  promise: Promise<ShopState>;
  local: ShopState | null;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  pending: boolean;
  add: (variantId: number, qty: number, preview?: Omit<CartLine, "qty">) => Promise<boolean>;
  setQty: (variantId: number, qty: number) => void;
  toggleWish: (productId: number) => void;
};

const ShopContext = createContext<Ctx | null>(null);

// Read at click time: usePathname() in this root-level provider would hold back prerendering of dynamic routes.
const signInHref = () => `/auth/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`;
const newest = (a: ShopState | null, b: ShopState) => (a && a.at >= b.at ? a : b);

export function ShopProvider({ state, children }: { state: Promise<ShopState>; children: React.ReactNode }) {
  const router = useRouter();
  const [local, setLocal] = useState<ShopState | null>(null);
  const localRef = useRef<ShopState | null>(null);
  const [inflight, setInflight] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Latest server promise, for mutations started from callbacks created in an earlier render.
  const promiseRef = useRef(state);
  useLayoutEffect(() => {
    promiseRef.current = state;
  }, [state]);

  const current = useCallback(async () => newest(localRef.current, await promiseRef.current), []);
  const commit = useCallback((next: ShopState) => {
    localRef.current = next;
    setLocal(next);
  }, []);
  /** Optimistic change: same `at` as its source, so any newer server state still wins. */
  const optimistic = (s: ShopState, patch: Partial<ShopState>) => commit({ ...s, ...patch, at: s.at });
  const withLines = (s: ShopState, lines: CartLine[]) => ({ cart: { ...s.cart, lines, ...cartTotals(lines) } });

  const run = useCallback(async <T,>(work: () => Promise<T>) => {
    setInflight((n) => n + 1);
    try {
      return await work();
    } finally {
      setInflight((n) => n - 1);
    }
  }, []);

  const add = useCallback<Ctx["add"]>(
    (variantId, qty, preview) =>
      run(async () => {
        const before = await current();
        const existing = before.cart.lines.find((l) => l.variantId === variantId);
        const lines = existing
          ? before.cart.lines.map((l) => (l.variantId === variantId ? { ...l, qty: Math.min(l.qty + qty, l.stock, 99) } : l))
          : preview
            ? [...before.cart.lines, { ...preview, qty }]
            : before.cart.lines;
        optimistic(before, withLines(before, lines));
        setDrawerOpen(true);
        try {
          const res = await addToCart({ variantId, qty });
          if (res.data) commit({ ...(await current()), cart: res.data, at: res.at });
          else commit(before);
          if (!res.ok) toast.error(res.error);
          return res.ok;
        } catch {
          commit(before);
          toast.error("Сагсанд нэмж чадсангүй. Дахин оролдоно уу.");
          return false;
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- optimistic/withLines are pure helpers
    [commit, current, run],
  );

  const setQty = useCallback<Ctx["setQty"]>(
    (variantId, qty) =>
      void run(async () => {
        const before = await current();
        const lines = qty <= 0 ? before.cart.lines.filter((l) => l.variantId !== variantId) : before.cart.lines.map((l) => (l.variantId === variantId ? { ...l, qty } : l));
        optimistic(before, withLines(before, lines));
        try {
          const res = await updateCartLine({ variantId, qty: Math.max(0, qty) });
          if (res.ok) commit({ ...(await current()), cart: res.data, at: res.at });
          else {
            commit(before);
            toast.error(res.error);
          }
        } catch {
          commit(before);
          toast.error("Сагсыг шинэчилж чадсангүй. Дахин оролдоно уу.");
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- optimistic/withLines are pure helpers
    [commit, current, run],
  );

  const toggleWish = useCallback<Ctx["toggleWish"]>(
    (productId) =>
      void run(async () => {
        const before = await current();
        if (before.wishlist === null) {
          router.push(signInHref());
          return;
        }
        const had = before.wishlist.includes(productId);
        optimistic(before, { wishlist: had ? before.wishlist.filter((id) => id !== productId) : [...before.wishlist, productId] });
        try {
          const res = await toggleWishlist({ productId });
          if (res.ok) {
            commit({ ...(await current()), wishlist: res.data, at: res.at });
            if (location.pathname === "/wishlist") router.refresh(); // the page's grid is server-rendered
            toast(had ? "Хадгалснаас хаслаа" : "Хадгаллаа", { action: had ? undefined : { label: "Үзэх", onClick: () => router.push("/wishlist") } });
          } else {
            commit(before);
            if (res.code === "AUTH") router.push(signInHref());
            else toast.error(res.error);
          }
        } catch {
          commit(before);
          toast.error("Хадгалж чадсангүй. Дахин оролдоно уу.");
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- optimistic is a pure helper
    [commit, current, router, run],
  );

  const value = useMemo(
    () => ({ promise: state, local, drawerOpen, setDrawerOpen, pending: inflight > 0, add, setQty, toggleWish }),
    [state, local, drawerOpen, inflight, add, setQty, toggleWish],
  );
  return <ShopContext value={value}>{children}</ShopContext>;
}

export function useShop() {
  const ctx = use(ShopContext);
  if (!ctx) throw new Error("useShop must be used inside <ShopProvider>");
  return ctx;
}

/** The visitor's current state. Suspends until the server has read the session: render behind <Suspense>. */
export function useShopState(): ShopState {
  const ctx = useShop();
  return newest(ctx.local, use(ctx.promise));
}
