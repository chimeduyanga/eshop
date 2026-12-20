"use server";

import { redirect } from "next/navigation";
import { db } from "@/db";
import { getUser } from "@/lib/auth/server";
import { checkoutSchema, type CheckoutFieldErrors, type CheckoutState } from "@/lib/checkout-form";
import { ensureCartId } from "@/server/cart";
import { createOrder } from "@/server/checkout";
import { parseOrderId } from "@/server/orders";
import { paymentDeps } from "@/server/payment-service";
import { cancelPendingOrder } from "@/server/payments";
import { rateLimit } from "@/server/ratelimit";

// Public endpoints: the user comes from the session, the cart from the DB, prices from the DB. The form only
// supplies the address, shipping choice and receipt details.

export async function placeOrder(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const values = Object.fromEntries([...formData.entries()].filter(([k, v]) => !k.startsWith("$") && typeof v === "string")) as Record<string, string>;
  const user = await getUser();
  if (!user) redirect("/auth/sign-in?next=%2Fcheckout");

  const parsed = checkoutSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: CheckoutFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof CheckoutFieldErrors;
      fieldErrors[key] ??= issue.message;
    }
    return { error: "Мэдээллээ шалгаад дахин оролдоно уу.", fieldErrors, values };
  }
  if (!(await rateLimit(db, `checkout:${user.id}`, 10, 600))) {
    return { error: "Хэт олон оролдлого хийлээ. Хэдэн минутын дараа дахин оролдоно уу.", values };
  }

  const f = parsed.data;
  const { cartId } = await ensureCartId();
  const result = await createOrder(paymentDeps(), {
    userId: user.id,
    email: user.email,
    cartId,
    address: { name: f.name, phone: f.phone, city: "Улаанбаатар", district: f.district, khoroo: `${f.khoroo}-р хороо`, line1: f.line1, note: f.note },
    shippingMethod: f.shippingMethod,
    receipt: { type: f.receiptType, consumerNo: f.consumerNo, customerRegNo: f.customerRegNo },
  });
  if (!result.ok) return { error: result.message, values };
  redirect(`/checkout/pay/${result.orderId}`);
}

export async function cancelOrder(formData: FormData) {
  const user = await getUser();
  if (!user) redirect("/auth/sign-in");
  const orderId = parseOrderId(String(formData.get("orderId") ?? ""));
  if (orderId) await cancelPendingOrder(db, orderId, { actor: "customer", note: "Хэрэглэгч цуцалсан", userId: user.id });
  redirect(`/checkout/cancel?order=${orderId ?? ""}`);
}
