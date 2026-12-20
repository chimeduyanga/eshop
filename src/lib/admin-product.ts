// Product editor input, shared by the editor (client) and saveProduct (server, the real check).
import { z } from "zod";
import { PRODUCT_STATUSES } from "@/db/schema";

const mnt = z.number().int("Бүхэл төгрөг оруулна уу").min(0).max(100_000_000, "Үнэ хэт өндөр байна");
const mediaUrl = z.string().max(2000).regex(/^(\/|https:\/\/)/, "Файлыг эхлээд байршуулна уу");

export const productInput = z
  .object({
    id: z.number().int().positive().optional(),
    name: z.string().trim().min(1, "Барааны нэр заавал").max(200),
    slug: z
      .string()
      .trim()
      .min(1, "Slug заавал")
      .max(200)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug-д зөвхөн латин жижиг үсэг, тоо, зураас"),
    categoryId: z.number().int().positive("Ангилал сонгоно уу"),
    brand: z.string().trim().max(100),
    status: z.enum(PRODUCT_STATUSES),
    description: z.string().trim().max(10_000),
    highlights: z.array(z.string().trim().min(1).max(300)).max(20),
    tags: z.array(z.string().trim().min(1).max(50)).max(30),
    specs: z.array(z.tuple([z.string().trim().min(1).max(100), z.string().trim().min(1).max(500)])).max(40),
    images: z.array(mediaUrl).max(20),
    video: mediaUrl.optional(),
    seoTitle: z.string().trim().max(70, "SEO гарчиг 70 тэмдэгтээс ихгүй"),
    seoDescription: z.string().trim().max(160, "SEO тайлбар 160 тэмдэгтээс ихгүй"),
    variants: z
      .array(
        z.object({
          id: z.number().int().positive().optional(),
          sku: z
            .string()
            .trim()
            .min(1, "Хувилбар бүрд SKU заавал")
            .max(64)
            .regex(/^[A-Za-z0-9-]+$/, "SKU-д латин үсэг, тоо, зураас"),
          color: z.string().trim().max(100),
          size: z.string().trim().max(20),
          priceMnt: mnt.min(100, "Хувилбар бүрд үнэ (≥100₮) заавал"),
          compareAtMnt: mnt.optional(),
          stock: z.number().int().min(0, "Нөөц сөрөг байж болохгүй").max(1_000_000),
          lowStockThreshold: z.number().int().min(0).max(10_000),
        }),
      )
      .min(1, "Дор хаяж нэг хувилбар нэмнэ үү")
      .max(100),
  })
  .superRefine((p, ctx) => {
    const combos = new Map<string, number>();
    const skus = new Map<string, number>();
    p.variants.forEach((v, i) => {
      const combo = `${v.color.toLowerCase()}|${v.size.toLowerCase()}`;
      if (combos.has(combo)) ctx.addIssue({ code: "custom", path: ["variants", i, "color"], message: `${combos.get(combo)! + 1}-р хувилбартай ижил өнгө, размертай байна` });
      else combos.set(combo, i);
      const sku = v.sku.toUpperCase();
      if (skus.has(sku)) ctx.addIssue({ code: "custom", path: ["variants", i, "sku"], message: `SKU ${sku} давхардсан байна` });
      else skus.set(sku, i);
      if (v.compareAtMnt && v.compareAtMnt <= v.priceMnt) {
        ctx.addIssue({ code: "custom", path: ["variants", i, "compareAtMnt"], message: "Хуучин үнэ одоогийн үнээс их байх ёстой" });
      }
    });
  });

export type ProductInput = z.input<typeof productInput>;

/** Latin slug from a (possibly Cyrillic) name: transliterated, lowercase, dashes. */
export function slugify(s: string) {
  const map: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m", н: "n",
    о: "o", ө: "u", п: "p", р: "r", с: "s", т: "t", у: "u", ү: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "sh",
    ъ: "", ы: "y", ь: "i", э: "e", ю: "yu", я: "ya",
  };
  return s
    .toLowerCase()
    .replace(/[а-яёөү]/g, (c) => map[c] ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 200);
}
