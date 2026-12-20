// MOCK visual search data (ASSUMPTION E1, like the reference repo): canned "analyses" that point at real catalog
// products. The real version would send the photo to a vision model and rank the catalog by image-embedding similarity.

export type Analysis = { attributes: string[]; matches: [slug: string, score: number][] };

export const EXAMPLES: { src: string; label: string; analysis: Analysis }[] = [
  {
    src: "/placeholders/cat-lighting.svg",
    label: "Уншлагын булан",
    analysis: {
      attributes: ["Ширээний гэрэл", "Маалинган бүрхүүл", "Дулаан 2700K туяа", "Чулуу ба шавар", "Зааны яс / элсэн өнгө"],
      matches: [["pleated-linen-table-lamp", 96], ["travertine-dome-lamp", 91], ["dune-stoneware-vase", 78], ["terra-vase-trio", 72]],
    },
  },
  {
    src: "/placeholders/cat-knitwear.svg",
    label: "Өвлийн сүлжмэл",
    analysis: {
      attributes: ["Сүлжмэл", "Бүдүүн бүтэц", "Овъёос, тэмээн шаргал өнгө", "Ноос", "Сул загвар"],
      matches: [["cable-knit-cardigan", 94], ["merino-crew-sweater", 92], ["cashmere-rib-beanie", 85], ["waffle-wool-throw", 74]],
    },
  },
  {
    src: "/placeholders/cat-ceramics.svg",
    label: "Тавиурын чимэглэл",
    analysis: {
      attributes: ["Шавар эдлэл", "Гөлгөр биш паалан", "Байгалийн хэлбэр", "Шороон өнгө", "Гар урлал"],
      matches: [["terra-vase-trio", 95], ["dune-stoneware-vase", 93], ["speckled-mug-set", 84], ["pleated-linen-table-lamp", 69]],
    },
  },
];

export const UPLOAD_ANALYSIS: Analysis = {
  attributes: ["Дулаан саарал өнгө", "Байгалийн материал", "Зөөлөн гэрэлтүүлэг", "Энгийн чимэглэл"],
  matches: [["cove-boucle-lounge-chair", 88], ["waffle-wool-throw", 86], ["pleated-linen-table-lamp", 83], ["arc-walnut-side-table", 80]],
};

export const VISUAL_SEARCH_SLUGS = [...new Set([...EXAMPLES.flatMap((e) => e.analysis.matches), ...UPLOAD_ANALYSIS.matches].map(([s]) => s))];
