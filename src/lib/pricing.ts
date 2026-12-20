// Order totals, shared by the checkout form (client) and createOrder (server). Whole tögrög.
import type { ShippingMethod } from "@/db/schema";
import { FREE_SHIPPING_THRESHOLD_MNT, SHIPPING_OPTIONS } from "./constants";

/** Prices include VAT (ASSUMPTION B3): the 10% VAT contained in a gross amount. */
export const vatIncluded = (grossMnt: number) => Math.round((grossMnt * 10) / 110);

/** Free shipping (≥ 300,000₮) covers the standard option; express is always charged. ASSUMPTION. */
export function shippingFor(subtotalMnt: number, method: ShippingMethod) {
  if (method === "standard" && subtotalMnt >= FREE_SHIPPING_THRESHOLD_MNT) return 0;
  return SHIPPING_OPTIONS[method].priceMnt;
}

export function quote(subtotalMnt: number, method: ShippingMethod) {
  const shippingMnt = shippingFor(subtotalMnt, method);
  const totalMnt = subtotalMnt + shippingMnt;
  return { subtotalMnt, shippingMnt, totalMnt, taxMnt: vatIncluded(totalMnt) };
}
