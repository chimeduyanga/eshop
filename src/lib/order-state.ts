// Order state machine (Implementation Plan §1.2). Pure: no DB, safe to import anywhere.
// Every status change on the server goes through assertTransition(); anything not listed is refused.

import type { OrderStatus } from "@/db/schema";

/** Who is asking for the change. "payment" is markPaid (callback / poll / cron) and nothing else. */
export type Actor = "payment" | "system" | "customer" | "admin" | "refund";

const REFUNDS: OrderStatus[] = ["partially_refunded", "refunded"];

const RULES: Record<OrderStatus, Partial<Record<OrderStatus, Actor[]>>> = {
  pending: { paid: ["payment"], cancelled: ["system", "customer", "admin"] },
  // A late payment may revive a cancelled order, but only through markPaid and only if stock can be taken again.
  cancelled: { paid: ["payment"] },
  paid: { processing: ["admin"], ...Object.fromEntries(REFUNDS.map((s) => [s, ["refund"]])) },
  processing: { shipped: ["admin"], ...Object.fromEntries(REFUNDS.map((s) => [s, ["refund"]])) },
  shipped: { delivered: ["admin"], ...Object.fromEntries(REFUNDS.map((s) => [s, ["refund"]])) },
  delivered: Object.fromEntries(REFUNDS.map((s) => [s, ["refund"]])),
  partially_refunded: { partially_refunded: ["refund"], refunded: ["refund"] },
  refunded: {},
};

export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor) {
  return RULES[from]?.[to]?.includes(actor) ?? false;
}

export class TransitionError extends Error {
  constructor(
    readonly from: OrderStatus,
    readonly to: OrderStatus,
    readonly actor: Actor,
  ) {
    super(`order transition ${from} → ${to} is not allowed for ${actor}`);
  }
}

export function assertTransition(from: OrderStatus, to: OrderStatus, actor: Actor) {
  if (!canTransition(from, to, actor)) throw new TransitionError(from, to, actor);
}

/** Statuses an admin may pick next (the admin UI offers only these). */
export function nextStatusesFor(from: OrderStatus, actor: Actor): OrderStatus[] {
  return (Object.keys(RULES[from] ?? {}) as OrderStatus[]).filter((to) => canTransition(from, to, actor));
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Төлбөр хүлээгдэж байна",
  paid: "Төлөгдсөн",
  processing: "Бэлтгэж байна",
  shipped: "Хүргэлтэд гарсан",
  delivered: "Хүргэгдсэн",
  cancelled: "Цуцлагдсан",
  refunded: "Буцаагдсан",
  partially_refunded: "Хэсэгчлэн буцаагдсан",
};
