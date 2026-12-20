import { describe, expect, it } from "vitest";
import { ORDER_STATUSES } from "@/db/schema";
import { assertTransition, canTransition, nextStatusesFor, TransitionError } from "@/lib/order-state";

describe("order state machine", () => {
  it("only markPaid ('payment') can make an order paid", () => {
    expect(canTransition("pending", "paid", "payment")).toBe(true);
    for (const actor of ["admin", "system", "customer", "refund"] as const) expect(canTransition("pending", "paid", actor)).toBe(false);
    expect(canTransition("cancelled", "paid", "payment")).toBe(true); // late payment
    expect(canTransition("cancelled", "paid", "admin")).toBe(false);
  });

  it("refuses skipping steps and going backwards", () => {
    expect(() => assertTransition("pending", "shipped", "admin")).toThrow(TransitionError);
    expect(() => assertTransition("paid", "delivered", "admin")).toThrow(TransitionError);
    expect(() => assertTransition("delivered", "shipped", "admin")).toThrow(TransitionError);
    expect(() => assertTransition("refunded", "paid", "payment")).toThrow(TransitionError);
    expect(() => assertTransition("paid", "cancelled", "customer")).toThrow(TransitionError);
  });

  it("offers an admin only the next fulfilment step", () => {
    expect(nextStatusesFor("paid", "admin")).toEqual(["processing"]);
    expect(nextStatusesFor("processing", "admin")).toEqual(["shipped"]);
    expect(nextStatusesFor("shipped", "admin")).toEqual(["delivered"]);
    expect(nextStatusesFor("refunded", "admin")).toEqual([]);
  });

  it("covers every status", () => {
    for (const s of ORDER_STATUSES) expect(() => nextStatusesFor(s, "admin")).not.toThrow();
  });
});
