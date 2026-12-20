import type { EbarimtStatus, OrderStatus, PaymentStatus, ProductStatus } from "@/db/schema";
import { ORDER_STATUS_LABELS } from "@/lib/order-state";
import { cn } from "@/lib/utils";

const TONE = {
  neutral: "bg-muted text-muted-foreground ring-foreground/10",
  info: "bg-sky-50 text-sky-800 ring-sky-700/15",
  warn: "bg-amber-50 text-amber-800 ring-amber-700/20",
  good: "bg-emerald-50 text-emerald-800 ring-emerald-700/15",
  bad: "bg-red-50 text-red-700 ring-red-700/15",
};
export type Tone = keyof typeof TONE;

export function Pill({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-5.5 items-center gap-1.5 rounded-full px-2 font-sans text-xs font-medium whitespace-nowrap ring-1 ring-inset", TONE[tone], className)}>
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {children}
    </span>
  );
}

const ORDER_TONE: Record<OrderStatus, Tone> = {
  pending: "warn",
  paid: "info",
  processing: "info",
  shipped: "info",
  delivered: "good",
  cancelled: "neutral",
  refunded: "bad",
  partially_refunded: "warn",
};
export const OrderStatusBadge = ({ status }: { status: OrderStatus }) => <Pill tone={ORDER_TONE[status]}>{ORDER_STATUS_LABELS[status]}</Pill>;

const PRODUCT: Record<ProductStatus, [Tone, string]> = { active: ["good", "Идэвхтэй"], draft: ["warn", "Ноорог"], archived: ["neutral", "Архивласан"] };
export const ProductStatusBadge = ({ status }: { status: ProductStatus }) => <Pill tone={PRODUCT[status][0]}>{PRODUCT[status][1]}</Pill>;

const PAYMENT: Record<PaymentStatus, [Tone, string]> = {
  creating: ["neutral", "Үүсгэж байна"],
  open: ["warn", "Нээлттэй"],
  paid: ["good", "Төлөгдсөн"],
  expired: ["neutral", "Хугацаа дууссан"],
  create_failed: ["bad", "Үүсгэж чадаагүй"],
  amount_mismatch: ["bad", "Дүн зөрсөн"],
  paid_needs_refund: ["bad", "Буцаалт хэрэгтэй"],
};
export const PaymentStatusBadge = ({ status }: { status: PaymentStatus }) => <Pill tone={PAYMENT[status][0]}>{PAYMENT[status][1]}</Pill>;

const RECEIPT: Record<EbarimtStatus, [Tone, string]> = {
  pending: ["warn", "Олгож байна"],
  issued: ["good", "Олгогдсон"],
  unknown: ["warn", "Хариу тодорхойгүй"],
  failed: ["bad", "Амжилтгүй"],
  returned: ["neutral", "Буцаагдсан"],
};
export const ReceiptStatusBadge = ({ status }: { status: EbarimtStatus }) => <Pill tone={RECEIPT[status][0]}>{RECEIPT[status][1]}</Pill>;

export function StockPill({ stock, threshold }: { stock: number; threshold: number }) {
  if (stock === 0) return <Pill tone="bad">Дууссан</Pill>;
  if (stock <= threshold) return <Pill tone="warn">Бага үлдсэн</Pill>;
  return <Pill tone="good">Хангалттай</Pill>;
}
