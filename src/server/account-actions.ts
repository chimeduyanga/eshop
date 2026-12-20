"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auth, getUser } from "@/lib/auth/server";
import type { ReviewInput } from "@/lib/review";
import { deleteAccountCore } from "@/server/account";
import { submitReviewCore, type ReviewResult } from "@/server/reviews";

// Account server actions: public endpoints, so the user always comes from the session, never from the client.

type Result = { ok: true } | { ok: false; error: string };
const SIGNED_OUT = { ok: false as const, error: "Дахин нэвтэрнэ үү." };

export async function submitReview(input: ReviewInput): Promise<ReviewResult> {
  const user = await getUser();
  if (!user) return SIGNED_OUT;
  const r = await submitReviewCore(db, user, input);
  if (r.ok) updateTag("products"); // the product page and rating stars are cached under this tag
  return r;
}

export async function updateProfileName(input: { name: string }): Promise<Result> {
  const user = await getUser();
  if (!user) return SIGNED_OUT;
  const p = z.object({ name: z.string().trim().min(2, "Нэрээ бичнэ үү").max(80, "Нэр хэт урт байна") }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const res = await auth.updateUser({ name: p.data.name });
  if (res.error) return { ok: false, error: "Нэрийг хадгалж чадсангүй. Дахин оролдоно уу." };
  refresh();
  return { ok: true };
}

/** The user types this word to confirm. */
const CONFIRM_WORD = "УСТГАХ";

export async function deleteAccount(input: { confirm: string }): Promise<Result> {
  const user = await getUser();
  if (!user) return SIGNED_OUT;
  if (input.confirm?.trim().toUpperCase() !== CONFIRM_WORD) return { ok: false, error: `Баталгаажуулахын тулд «${CONFIRM_WORD}» гэж бичнэ үү.` };
  if (user.role === "admin") return { ok: false, error: "Админ бүртгэлийг энд устгах боломжгүй (эхлээд админ эрхийг хасна)." };
  // Sign out first, while the session is still valid: it clears the session cookies (including the cached user data),
  // so nothing keeps the deleted account "signed in" for the cookie cache's lifetime.
  await auth.signOut().catch(() => null);
  if (!(await deleteAccountCore(db, user.id))) return { ok: false, error: "Бүртгэл олдсонгүй." };
  updateTag("products"); // their reviews are gone, ratings changed
  return { ok: true };
}
