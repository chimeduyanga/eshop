import { TIME_ZONE } from "./constants";

export { cn } from "cn";

const mnt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** 1250000 -> "1,250,000₮" (whole tögrög, no decimals). */
export const formatMnt = (amount: number) => `${mnt.format(amount)}₮`;

const dateFmt = new Intl.DateTimeFormat("mn-MN", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: TIME_ZONE,
});

/** ISO date/timestamp -> Mongolian long date in Ulaanbaatar time. */
export const formatDate = (d: string | Date) => dateFmt.format(new Date(d));

const shortFmt = new Intl.DateTimeFormat("mn-MN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE });

/** Compact date + time for admin tables, e.g. "12-р сарын 17 14:05" (Ulaanbaatar time). */
export const formatShortDate = (d: string | Date) => shortFmt.format(new Date(d));

/** Display number for an order id, e.g. 1042 -> "ORD-1042". */
export const orderNumber = (id: number) => `ORD-${id}`;
