import { describe, expect, it } from "vitest";
import { checkoutSchema } from "@/lib/checkout-form";
import { quote, vatIncluded } from "@/lib/pricing";

const ok = { name: "Бат", phone: "9911 2233", district: "Хан-Уул", khoroo: "15", line1: "21-р байр, 45 тоот", shippingMethod: "standard", receiptType: "citizen" };
const errors = (v: object) => {
  const r = checkoutSchema.safeParse(v);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message]));
};

describe("checkout form", () => {
  it("accepts a normal UB address and normalises the phone", () => {
    const r = checkoutSchema.parse(ok);
    expect(r).toMatchObject({ phone: "99112233", khoroo: 15 });
    expect(r.note).toBeUndefined();
    expect(r.consumerNo).toBeUndefined();
  });

  it("explains each problem in Mongolian", () => {
    expect(errors({ ...ok, phone: "12345" })).toEqual({ phone: "Утасны дугаар 8 оронтой байна" });
    expect(errors({ ...ok, district: "Дархан" })).toEqual({ district: "Дүүргээ сонгоно уу" });
    expect(errors({ ...ok, consumerNo: "123" })).toEqual({ consumerNo: "Хэрэглэгчийн дугаар 8 оронтой" });
  });

  it("requires a 7-digit register number for a company receipt — even when other fields are wrong too", () => {
    expect(errors({ ...ok, receiptType: "organization" })).toEqual({ customerRegNo: "Байгууллагын регистрийн дугаар (7 орон) шаардлагатай" });
    expect(errors({ ...ok, receiptType: "organization", customerRegNo: "12345678" })).toEqual({ customerRegNo: "Байгууллагын регистр 7 оронтой" });
    expect(errors({ ...ok, phone: "1", receiptType: "organization" })).toMatchObject({ phone: expect.any(String), customerRegNo: expect.any(String) });
    expect(errors({ ...ok, receiptType: "organization", customerRegNo: "1234567" })).toEqual({});
  });
});

describe("pricing", () => {
  it("standard shipping is free from 300,000₮; express is always 15,000₮", () => {
    expect(quote(147_000, "standard")).toMatchObject({ shippingMnt: 7_000, totalMnt: 154_000 });
    expect(quote(300_000, "standard")).toMatchObject({ shippingMnt: 0, totalMnt: 300_000 });
    expect(quote(300_000, "express")).toMatchObject({ shippingMnt: 15_000, totalMnt: 315_000 });
  });
  it("VAT is contained in the price (10/110), never added", () => {
    expect(vatIncluded(110_000)).toBe(10_000);
    expect(quote(147_000, "standard").taxMnt).toBe(14_000);
  });
});
