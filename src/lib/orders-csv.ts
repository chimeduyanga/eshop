// CSV export of orders for accounting (Implementation Plan C5). Pure, so it is unit-tested.
import { ORDER_STATUS_LABELS } from "@/lib/order-state";
import type { OrderStatus } from "@/db/schema";

/**
 * QPay fee is an ESTIMATE: Verify.MN doesn't report the bank's fee per invoice.
 * ceil(total × 1%) + 50₮ (ASSUMPTION C5, from Verify.MN's pricing page).
 */
export const qpayFeeEstimate = (totalMnt: number) => (totalMnt > 0 ? Math.ceil(totalMnt / 100) + 50 : 0);

export type CsvOrder = {
  id: number;
  createdAt: Date;
  status: OrderStatus;
  email: string;
  phone: string | null;
  subtotalMnt: number;
  shippingMnt: number;
  taxMnt: number;
  totalMnt: number;
  refundedMnt: number;
  paidAt: Date | null;
  ddtd: string | null;
};

const HEADERS = [
  "Захиалга",
  "Огноо (УБ)",
  "Төлөв",
  "Имэйл",
  "Утас",
  "Барааны дүн",
  "Хүргэлт",
  "НӨАТ (дотор нь)",
  "Нийт",
  "Буцаасан",
  "Цэвэр",
  "QPay шимтгэл (тооцоолсон)",
  "Төлсөн огноо",
  "И-баримт ДДТД",
];

/** RFC 4180 quoting, plus a guard against spreadsheet formula injection (=, +, -, @ at the start). */
export function csvCell(v: string | number | null) {
  if (v === null) return "";
  if (typeof v === "number") return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const ubTime = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ulaanbaatar", dateStyle: "short", timeStyle: "short" });

export function ordersCsv(rows: CsvOrder[]) {
  const paidStatuses: OrderStatus[] = ["paid", "processing", "shipped", "delivered", "partially_refunded", "refunded"];
  const lines = rows.map((o) => {
    const paid = paidStatuses.includes(o.status);
    return [
      `ORD-${o.id}`,
      ubTime.format(o.createdAt),
      ORDER_STATUS_LABELS[o.status],
      o.email,
      o.phone,
      o.subtotalMnt,
      o.shippingMnt,
      o.taxMnt,
      o.totalMnt,
      o.refundedMnt,
      paid ? o.totalMnt - o.refundedMnt : 0,
      paid ? qpayFeeEstimate(o.totalMnt) : 0,
      o.paidAt ? ubTime.format(o.paidAt) : null,
      o.ddtd,
    ]
      .map(csvCell)
      .join(",");
  });
  // BOM so Excel opens the Cyrillic as UTF-8; CRLF per RFC 4180.
  return "\uFEFF" + [HEADERS.map(csvCell).join(","), ...lines].join("\r\n") + "\r\n";
}
