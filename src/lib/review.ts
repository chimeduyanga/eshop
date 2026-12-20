// Review input and display name. Pure: shared by the review dialog (client) and the server action (the real check).
import { z } from "zod";

export const reviewInput = z.object({
  productId: z.number().int().positive().max(2_147_483_647),
  rating: z.number().int().min(1, "Од сонгоно уу").max(5),
  title: z.string().trim().min(1, "Гарчиг бичнэ үү").max(120, "Гарчиг 120 тэмдэгтээс ихгүй"),
  body: z.string().trim().min(10, "Дор хаяж 10 тэмдэгт бичнэ үү").max(4000, "4000 тэмдэгтээс ихгүй"),
});
export type ReviewInput = z.infer<typeof reviewInput>;

/**
 * Public author name, never the full surname: "Дорж Бат-Эрдэнэ" or "Д.Бат-Эрдэнэ" → "Бат-Эрдэнэ Д.".
 * Sign-up asks for "Овог нэр" (surname first), the Mongolian order; a single word is shown as is.
 */
export function authorDisplayName(fullName: string | null | undefined) {
  const name = (fullName ?? "").replace(/\s+/g, " ").trim();
  if (!name) return "Худалдан авагч";
  const dotted = /^(\p{L})[\p{L}-]*\.\s*(\S.*)$/u.exec(name); // "Д.Бат-Эрдэнэ", "Дорж. Бат-Эрдэнэ"
  if (dotted) return `${dotted[2].split(" ").at(-1)} ${dotted[1].toUpperCase()}.`;
  const parts = name.split(" ");
  if (parts.length === 1) return parts[0].slice(0, 40);
  return `${parts.at(-1)!.slice(0, 40)} ${parts[0][0].toUpperCase()}.`;
}

/**
 * MOCK "AI review summary" (ASSUMPTION E1, like the reference repo's mock AI parts): a deterministic summary of the
 * ratings and the latest review titles. No model is called. null below 3 reviews (too few to summarize).
 */
export function reviewSummary(ratingAvg: number, ratingCount: number, distribution: { rating: number; n: number }[], recentTitles: string[]) {
  if (ratingCount < 3) return null;
  const n = (r: number) => distribution.find((d) => d.rating === r)?.n ?? 0;
  const positive = Math.round(((n(4) + n(5)) / ratingCount) * 100);
  const low = n(1) + n(2);
  const tone =
    ratingAvg >= 4.5 ? "Худалдан авагчдад маш их таалагдсан бараа." : ratingAvg >= 4 ? "Ихэнх худалдан авагч сэтгэл хангалуун байна." : ratingAvg >= 3 ? "Санал бодол холимог байна." : "Олон худалдан авагч сэтгэл дундуур үлдсэн байна.";
  const titles = [...new Set(recentTitles.map((t) => t.trim()).filter(Boolean))].slice(0, 2);
  return [
    tone,
    `${ratingCount} сэтгэгдлийн ${positive}% нь 4–5 од өгсөн.`,
    titles.length ? `Сүүлийн сэтгэгдлүүдэд ${titles.map((t) => `«${t}»`).join(", ")} гэж дурджээ.` : "",
    low ? `${low} хүн 1–2 од өгсөн тул доорх сэтгэгдлүүдийг уншаад шийдээрэй.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
