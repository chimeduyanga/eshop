import { CartDrawer } from "@/components/shop/cart-ui";
import { CompareTray } from "@/components/shop/compare";
import { Footer } from "@/components/shop/footer";
import { Header } from "@/components/shop/header";
import { ShopProvider } from "@/components/shop/shop-provider";
import { StylistChat } from "@/components/shop/stylist";
import { getShopState } from "@/server/cart";

/** Header, footer, cart drawer and compare tray around a shop page (used by the (shop) layout and the 404 page). */
export function ShopChrome({ children }: { children: React.ReactNode }) {
  // Not awaited: the static shell renders now; the visitor's state streams to whatever reads it behind <Suspense>.
  const state = getShopState();
  return (
    <ShopProvider state={state}>
      <a href="#main" className="sr-only z-50 rounded-full bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Үндсэн агуулга руу шилжих
      </a>
      <Header />
      <div id="main" className="flex flex-1 flex-col">
        {children}
      </div>
      <Footer />
      <CartDrawer />
      <CompareTray />
      <StylistChat />
    </ShopProvider>
  );
}
