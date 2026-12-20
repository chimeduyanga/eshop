// Checkout form rules, shared by the form (client hints) and the server action (the real check).
import { z } from "zod";

/** Ulaanbaatar's districts (delivery is UB only, ASSUMPTION D5). */
export const UB_DISTRICTS = [
  "Баянгол",
  "Баянзүрх",
  "Сонгинохайрхан",
  "Сүхбаатар",
  "Хан-Уул",
  "Чингэлтэй",
  "Налайх",
  "Багануур",
  "Багахангай",
] as const;

const digits = (s: unknown) => (typeof s === "string" ? s.replace(/[\s-]/g, "") : s);
const trimmed = (s: unknown) => (typeof s === "string" ? s.trim() : s);
const optional = (s: unknown) => (typeof s === "string" && s.trim() === "" ? undefined : s);

export const checkoutSchema = z
  .object({
    name: z.preprocess(trimmed, z.string().min(2, "Нэрээ оруулна уу").max(80, "Нэр хэт урт байна")),
    phone: z.preprocess(digits, z.string().regex(/^[0-9]{8}$/, "Утасны дугаар 8 оронтой байна")),
    district: z.enum(UB_DISTRICTS, "Дүүргээ сонгоно уу"),
    khoroo: z.coerce.number("Хороогоо оруулна уу").int("Хороогоо оруулна уу").min(1, "Хороо 1–45").max(45, "Хороо 1–45"),
    line1: z.preprocess(trimmed, z.string().min(5, "Байр, орц, тоот зэргээ дэлгэрэнгүй бичнэ үү").max(200, "Хаяг хэт урт байна")),
    note: z.preprocess(optional, z.string().trim().max(200, "Тэмдэглэл хэт урт байна").optional()),
    shippingMethod: z.enum(["standard", "express"], "Хүргэлтээ сонгоно уу"),
    receiptType: z.enum(["citizen", "organization"]),
    consumerNo: z.preprocess((s) => optional(digits(s)), z.string().regex(/^[0-9]{8}$/, "Хэрэглэгчийн дугаар 8 оронтой").optional()),
    customerRegNo: z.preprocess((s) => optional(digits(s)), z.string().regex(/^[0-9]{7}$/, "Байгууллагын регистр 7 оронтой").optional()),
  })
  .refine((v) => v.receiptType !== "organization" || !!v.customerRegNo, {
    path: ["customerRegNo"],
    message: "Байгууллагын регистрийн дугаар (7 орон) шаардлагатай",
    // Also report it when other fields are invalid, so the customer sees every problem at once.
    when: (p) => typeof p.value === "object" && p.value !== null && (p.value as { receiptType?: unknown }).receiptType === "organization",
  });

export type CheckoutFields = z.input<typeof checkoutSchema>;
export type CheckoutFieldErrors = Partial<Record<keyof CheckoutFields, string>>;
export type CheckoutState = { error?: string; fieldErrors?: CheckoutFieldErrors; values?: Record<string, string> } | null;
