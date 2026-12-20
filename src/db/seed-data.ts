// Seed data for scripts/seed.ts — placeholder catalog (ASSUMPTION E2: replace with real products before launch).
// Plain data, no imports: plain Node runs this file.
// Prices: reference USD × 3,500, rounded to 1,000₮ (ASSUMPTION D3) — awaiting owner approval.
// Images point to /placeholders/* (generated in phase 3); the reference repo's photos are not licensed.

type Color = { name: string; hex: string; image?: string };
type SeedProduct = {
  slug: string;
  name: string;
  category: string;
  priceMnt: number;
  compareAtMnt?: number;
  gallery: string[];
  colors?: Color[];
  sizes?: string[];
  soldOutSizes?: string[];
  stock: number;
  isNew?: boolean;
  description: string;
  highlights: string[];
  specs: [string, string][];
};
type Status = "pending" | "paid" | "processing" | "shipped" | "delivered" | "cancelled" | "refunded" | "partially_refunded";
type LineSpec = [slug: string, qty: number, options?: string];

const img = (name: string) => `/placeholders/${name}.svg`;
const SHIPPING_SPEC: [string, string] = ["Хүргэлт", "300,000₮-өөс дээш үнэгүй · Улаанбаатарт 2–3 хоног"];

export const categories = [
  { slug: "living", name: "Тавилга", blurb: "Амьдарч буй өрөөндөө зориулсан зөөлөн хэлбэртэй, баримал мэт тавилга." },
  { slug: "lighting", name: "Гэрэлтүүлэг", blurb: "Маалинга, чулуу, цаасаар дамжсан дулаан, намуухан гэрэл." },
  { slug: "ceramics", name: "Керамик", blurb: "Ширээ болон тавиурт зориулсан гар аргаар эргүүлсэн шавар эдлэл." },
  { slug: "textiles", name: "Нэхмэл эдлэл", blurb: "Өрөө бүрийг зөөллөх ноос, маалинга, хөвөн нэхмэл." },
  { slug: "knitwear", name: "Сүлжмэл хувцас", blurb: "Олон жил өмсөхөөр урласан мериносын болон ямааны ноолуур сүлжмэл." },
  { slug: "accessories", name: "Аксессуар", blurb: "Өдөр бүр хэрэглэх, чанартай, дуу намуухан эд зүйлс." },
].map((c) => ({ ...c, image: img(`cat-${c.slug}`) }));

export const products: SeedProduct[] = [
  {
    slug: "arc-walnut-side-table",
    name: "Arc Walnut Side Table",
    category: "living",
    priceMnt: 1_190_000,
    compareAtMnt: 1_470_000,
    gallery: [img("arc-walnut-side-table-1"), img("arc-walnut-side-table-2")],
    stock: 14,
    description:
      "Америк хушны ганц хэсэг модоор эргүүлж хийсэн Arc жижиг ширээ нь ямар ч талаас харахад гоё, элсэн цаг хэлбэрийн зөөлөн хөлтэй. Буйдан эсвэл ном унших сандлын хажууд дэнлүү, ном, халуун ундаа багтах хэмжээтэй.",
    highlights: ["Америк хушны цул модоор эргүүлсэн", "Гараар түрхсэн байгалийн тосон өнгөлгөө", "Бүрэн угсарсан байдлаар хүргэгдэнэ"],
    specs: [
      ["Материал", "Америк хушны цул мод, байгалийн тосон өнгөлгөө"],
      ["Хэмжээ", "Ø 45 × Ө 52 см"],
      ["Жин", "9.5 кг"],
      ["Арчилгаа", "Зөөлөн хуурай даавуугаар арчина. Жилд нэг удаа тосолно."],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "pleated-linen-table-lamp",
    name: "Pleated Linen Table Lamp",
    category: "lighting",
    priceMnt: 522_000,
    gallery: [img("pleated-linen-table-lamp-1"), img("pleated-linen-table-lamp-2")],
    stock: 4,
    description:
      "Гараар хуниасласан зааны ясан өнгийн маалинган бүрхүүл, судалтай шавар суурьтай. Асаахад маалинга нь зөөлөн хув өнгөөр гэрэлтэж, оффис бус, үдшийн тухтай орчин бүрдүүлнэ.",
    highlights: ["Гараар хуниасласан Бельгийн маалинган бүрхүүл", "Гараар паалантсан судалтай шавар суурь", "Бүдгэрүүлэгчтэй, 2700K дулаан чийдэнтэй"],
    specs: [
      ["Материал", "Шавар суурь, маалинган бүрхүүл"],
      ["Хэмжээ", "Ø 36 × Ө 54 см"],
      ["Чийдэн", "E27, 8W LED, 2700K (дагалдана)"],
      ["Утас", "2 м даавуун утас, бүдгэрүүлэгчтэй"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "dune-stoneware-vase",
    name: "Dune Stoneware Vase",
    category: "ceramics",
    priceMnt: 238_000,
    gallery: [img("dune-stoneware-vase-1"), img("dune-stoneware-vase-2")],
    stock: 32,
    description:
      "Хуурай элсэн өнгийн, зөөлөн цэгэн хээтэй паалантай өндөр нарийн ваар. Ганцаараа ч бүрэн төгс, нэг хатаасан цэцэгтэй бол бүр ч гоё.",
    highlights: ["Эргүүлж хийсэн тул нэг бүр нь өвөрмөц", "Цэгэн хээтэй царцмал элсэн паалан", "Дотор тал нь паалантай, ус гоожихгүй"],
    specs: [
      ["Материал", "Чулуун шавар"],
      ["Хэмжээ", "Ø 9 × Ө 34 см"],
      ["Арчилгаа", "Зөвхөн гараар угаана"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "merino-crew-sweater",
    name: "Merino Crew Sweater",
    category: "knitwear",
    priceMnt: 343_000,
    compareAtMnt: 448_000,
    gallery: [img("merino-crew-sweater-1"), img("merino-crew-sweater-2")],
    colors: [
      { name: "Oat", hex: "#d8ccbb", image: img("merino-crew-sweater-1") },
      { name: "Charcoal", hex: "#4a4744", image: img("merino-crew-sweater-charcoal") },
    ],
    sizes: ["XS", "S", "M", "L", "XL"],
    soldOutSizes: ["XL"],
    stock: 41,
    description:
      "Маш нарийн мериносын ноосоор сүлжсэн өдөр тутмын захгүй цамц: давхарлахад хөнгөн, дангаар өмсөхөд дулаан. Их бие нь чөлөөтэй, ханцуй, энгэр нь нямбай сүлжмэл хумиастай.",
    highlights: ["100% маш нарийн мериносын ноос, 17.5 микрон", "Чөлөөтэй загвар: бариу өмсөх бол нэг размер бага ав", "Ноосны горимоор машинд угаана"],
    specs: [
      ["Материал", "100% маш нарийн мериносын ноос"],
      ["Загвар", "Чөлөөтэй. Загвар өмсөгч 178 см, S размер өмссөн."],
      ["Арчилгаа", "Хүйтэн усанд ноосны горимоор угааж, дэлгэж хатаана."],
      ["Үйлдвэрлэсэн", "Итали"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "cove-boucle-lounge-chair",
    name: "Cove Bouclé Lounge Chair",
    category: "living",
    priceMnt: 4_515_000,
    gallery: [img("cove-boucle-lounge-chair-1"), img("cove-boucle-lounge-chair-2")],
    stock: 6,
    isNew: true,
    description:
      "Цөцгий өнгийн зөөлөн буклэ даавуугаар бүрсэн, царс модон хөлтэй гүнзгий амрах сандал. Дугуй түшлэг нь том түшлэгтэй сандал шиг овор ихгүйгээр таныг тэвэрнэ.",
    highlights: ["Ноос хольцтой буклэ бүрээс", "Царсны цул модон хөл", "Суудал нь доошоо суухгүй өндөр уян хөөсөн"],
    specs: [
      ["Материал", "Ноос хольцтой буклэ, царсны цул мод, HR хөөс"],
      ["Хэмжээ", "Ө 78 × Г 80 × Ө 74 см · Суудлын өндөр 42 см"],
      ["Арчилгаа", "Зөөлөн тоос сорогчоор цэвэрлэж, толбыг зөөлөн савангаар арчина."],
      ["Үйлдвэрлэсэн", "Португал"],
      ["Хүргэлт", "Угсралттай тусгай хүргэлт, 2–3 долоо хоног"],
    ],
  },
  {
    slug: "travertine-dome-lamp",
    name: "Travertine Dome Lamp",
    category: "lighting",
    priceMnt: 1_012_000,
    gallery: [img("travertine-dome-lamp-1"), img("travertine-dome-lamp-2")],
    stock: 9,
    isNew: true,
    description:
      "Өнгөлсөн травертин чулуун багана, дээрээ зөөлөн маалинган бөмбөгөр бүрхүүлтэй. Суурь бүрийг нэг ширхэг чулуунаас зүссэн тул судал нь зөвхөн танайх.",
    highlights: ["Италийн өнгөлсөн травертин суурь", "Маалинган бөмбөгөр бүрхүүл", "Бүдгэрүүлэгчтэй, 2700K дулаан чийдэнтэй"],
    specs: [
      ["Материал", "Травертин, маалинга, гууль эд анги"],
      ["Хэмжээ", "Ø 38 × Ө 48 см"],
      ["Чийдэн", "E27, 8W LED, 2700K (дагалдана)"],
      ["Үйлдвэрлэсэн", "Итали"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "terra-vase-trio",
    name: "Terra Vase Trio",
    category: "ceramics",
    priceMnt: 434_000,
    gallery: [img("terra-vase-trio-1"), img("terra-vase-trio-2")],
    stock: 18,
    description:
      "Цөцгий, цэгэн элсэн, тоосгон өнгийн гурван гар ваар, хамт тавихаар паалантсан. Бөөгнүүлж ч, тавиур дээр тараан ч тавьж болно.",
    highlights: ["Гурван өөр өндөртэй гурван ширхэг", "Царцмал ба гялгар паалангийн хослол", "Дотор тал нь паалантай, ус гоожихгүй"],
    specs: [
      ["Материал", "Чулуун шавар"],
      ["Хэмжээ", "Ө 16, 24, 30 см"],
      ["Арчилгаа", "Зөвхөн гараар угаана"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "waffle-wool-throw",
    name: "Waffle Wool Throw",
    category: "textiles",
    priceMnt: 336_000,
    gallery: [img("waffle-wool-throw-1"), img("waffle-wool-throw-2")],
    colors: [{ name: "Oatmeal", hex: "#d9cdb9" }],
    stock: 27,
    description:
      "Зөөлөн хурганы ноосоор гүн вафли хээтэй нэхсэн, нямбай захтай нөмрөг. Буйдан дээр хоёр хүнд хүрэлцэхүйц том, орны хөлд тавихад хөнгөн.",
    highlights: ["100% хурганы ноос", "130 × 180 см, хоёр хүнд хүрэлцэнэ", "Португалийн гэр бүлийн үйлдвэрт нэхсэн"],
    specs: [
      ["Материал", "100% хурганы ноос"],
      ["Хэмжээ", "130 × 180 см"],
      ["Арчилгаа", "Хими цэвэрлэгээ эсвэл хүйтэн усанд гараар угаана"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "cable-knit-cardigan",
    name: "Cable-Knit Cardigan",
    category: "knitwear",
    priceMnt: 588_000,
    gallery: [img("cable-knit-cardigan-1"), img("cable-knit-cardigan-2")],
    colors: [{ name: "Camel", hex: "#a8784b" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    soldOutSizes: ["XS"],
    stock: 22,
    isNew: true,
    description:
      "Тэмээн шаргал өнгийн ноосоор бүдүүн гогцоо хээтэй сүлжсэн, жинхэнэ эвэр товчтой энгэртэй цамц. Бага зэрэг том загвартай тул бүх зүйл дээр давхарлана.",
    highlights: ["80% ноос, 20% альпака", "Жинхэнэ эвэр товч", "Том загвар: ердийн размераа ав"],
    specs: [
      ["Материал", "80% ноос, 20% альпака"],
      ["Загвар", "Том"],
      ["Арчилгаа", "Хүйтэн усанд гараар угааж, дэлгэж хатаана."],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "everyday-leather-tote",
    name: "Everyday Leather Tote",
    category: "accessories",
    priceMnt: 858_000,
    gallery: [img("everyday-leather-tote-1"), img("everyday-leather-tote-2")],
    colors: [{ name: "Tan", hex: "#b07a4a" }],
    stock: 3,
    description:
      "Ургамлын аргаар идээлсэн арьсаар хийсэн, доторлогоогүй, хэлбэрээ барьдаг цүнх. Өдөр бүр үүрэх тусам өнгө нь гүнзгийрч, зөөлөрнө. 15 инчийн зөөврийн компьютер болон бусад бүх зүйл багтана.",
    highlights: ["Ургамлын аргаар идээлсэн бүтэн арьс", "15 инчийн зөөврийн компьютер багтана", "Дотор цахилгаантай халаас"],
    specs: [
      ["Материал", "Ургамлын аргаар идээлсэн бүтэн арьс"],
      ["Хэмжээ", "Ө 40 × Ө 34 × Г 14 см · Бариулын уналт 24 см"],
      ["Арчилгаа", "Хэдэн сар тутам арьсны тосоор тосолно"],
      ["Үйлдвэрлэсэн", "Испани"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "speckled-mug-set",
    name: "Speckled Mug, Set of 2",
    category: "ceramics",
    priceMnt: 147_000,
    gallery: [img("speckled-mug-set-1"), img("speckled-mug-set-2")],
    stock: 60,
    isNew: true,
    description:
      "Цэгэн хээтэй цөцгий паалантай, ёроолдоо түүхий шавар нь ил үлдсэн хоёр том аяга. Сайн аяга байх ёстой шигээ гарт жинтэй.",
    highlights: ["Хоёр ширхэг, тус бүр 350 мл", "Аяга угаагч, богино долгионы зууханд тохиромжтой", "Түүхий шавар ёроол"],
    specs: [
      ["Материал", "Чулуун шавар"],
      ["Багтаамж", "Тус бүр 350 мл"],
      ["Арчилгаа", "Аяга угаагч, богино долгионы зууханд тохиромжтой"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "cashmere-rib-beanie",
    name: "Cashmere Rib Beanie",
    category: "accessories",
    priceMnt: 203_000,
    gallery: [img("cashmere-rib-beanie-1"), img("cashmere-rib-beanie-2")],
    colors: [{ name: "Oatmeal", hex: "#d6c9b5" }],
    stock: 35,
    description:
      "Цэвэр ноолуураар судалтай сүлжсэн, гүн эргүүлгэтэй малгай. Өвөлжин гар сунгах жижигхэн тансаглал.",
    highlights: ["100% А зэрэглэлийн ноолуур", "Гүн эргүүлгэтэй", "Нэг размер"],
    specs: [
      ["Материал", "100% ноолуур"],
      ["Размер", "Нэг размер"],
      ["Арчилгаа", "Хүйтэн усанд гараар угааж, дэлгэж хатаана."],
      ["Үйлдвэрлэсэн", "Шотланд"],
      SHIPPING_SPEC,
    ],
  },
];

export const reviewTemplates = [
  { title: "Зурган дээрхтэйгээ яг адилхан", body: "Хайрцгаа онгойлгомогц чанар нь илт мэдрэгдсэн. Манай зочны өрөөнд зурган дээрхээс ч илүү гоё харагдаж байна." },
  { title: "Хүлээсний хэрэг байлаа", body: "Амласнаас хоёр хоногийн өмнө ирсэн. Бат бөх, нямбай хийцтэй, анхнаасаа энд байсан юм шиг санагдана." },
  { title: "Гоё, бодсоноос арай жижиг", body: "Маш гоё. Хэмжээг нь сайн шалгаарай: миний төсөөлснөөс арай жижиг байсан ч орондоо яг тохирсон." },
  { title: "Хоёр дахь удаагаа авлаа", body: "Өөрийнхөө хэрэглээд сар болоод найздаа бас авч өгсөн. Асуултад минь нэг цагийн дотор хариулсан." },
];

export const reviewAuthors = ["Номин Б.", "Тэмүүлэн Г.", "Сарнай Д.", "Билгүүн Э.", "Ану Ж.", "Мөнх-Эрдэнэ Ц.", "Уянга Л.", "Хулан О.", "Төгөлдөр Н.", "Оюун-Эрдэнэ С."];

/** Ulaanbaatar districts used for generated addresses. */
export const districts = ["Сүхбаатар", "Чингэлтэй", "Баянзүрх", "Хан-Уул", "Баянгол", "Сонгинохайрхан"];

/** The seeded admin's own address (their orders ship here). */
export const ownerAddress = { city: "Улаанбаатар", district: "Хан-Уул", khoroo: "15-р хороо", line1: "Зайсан, 12-р байр, 34 тоот" };

/** The first Neon Auth user's own orders (only seeded once someone has signed up). */
export const ownerOrders: { daysAgo: number; status: Status; lines: LineSpec[] }[] = [
  { daysAgo: 3, status: "shipped", lines: [["merino-crew-sweater", 1, "Oat · M"], ["dune-stoneware-vase", 1]] },
  { daysAgo: 30, status: "delivered", lines: [["pleated-linen-table-lamp", 1], ["speckled-mug-set", 1]] },
  { daysAgo: 50, status: "delivered", lines: [["waffle-wool-throw", 1, "Oatmeal"]] },
  { daysAgo: 80, status: "refunded", lines: [["everyday-leather-tote", 1, "Tan"]] },
];

/** Detailed recent orders from other customers (admin demo data). */
export const otherOrders: {
  daysAgo: number;
  hour: number;
  status: Status;
  name: string;
  email: string;
  phone: string;
  district: string;
  lines: LineSpec[];
  partialRefund?: string; // slug of the line refunded
}[] = [
  { daysAgo: 1, hour: 9, status: "cancelled", name: "Маралмаа Ч.", email: "maralmaa.ch@example.com", phone: "99110021", district: "Сүхбаатар", lines: [["travertine-dome-lamp", 1]] },
  { daysAgo: 1, hour: 14, status: "paid", name: "Батжаргал Т.", email: "batjargal.t@example.com", phone: "88120345", district: "Баянзүрх", lines: [["cable-knit-cardigan", 1, "Camel · M"], ["cashmere-rib-beanie", 1, "Oatmeal"]] },
  { daysAgo: 2, hour: 11, status: "processing", name: "Энхжин П.", email: "enkhjin.p@example.com", phone: "95330412", district: "Хан-Уул", lines: [["cove-boucle-lounge-chair", 1]] },
  { daysAgo: 2, hour: 19, status: "processing", name: "Төмөрбаатар Л.", email: "tumurbaatar.l@example.com", phone: "99450713", district: "Чингэлтэй", lines: [["speckled-mug-set", 2], ["dune-stoneware-vase", 1]] },
  { daysAgo: 3, hour: 16, status: "shipped", name: "Хонгорзул О.", email: "khongorzul.o@example.com", phone: "88560128", district: "Баянгол", lines: [["waffle-wool-throw", 1, "Oatmeal"], ["pleated-linen-table-lamp", 1]] },
  { daysAgo: 5, hour: 11, status: "delivered", name: "Сэргэлэн Р.", email: "sergelen.r@example.com", phone: "99670935", district: "Сонгинохайрхан", lines: [["arc-walnut-side-table", 1]] },
  { daysAgo: 12, hour: 10, status: "partially_refunded", name: "Элбэгзаяа П.", email: "elbegzaya.p@example.com", phone: "95780246", district: "Сүхбаатар", lines: [["merino-crew-sweater", 2, "Charcoal · S"], ["cashmere-rib-beanie", 1, "Oatmeal"]], partialRefund: "cashmere-rib-beanie" },
  { daysAgo: 15, hour: 8, status: "delivered", name: "Мөнхбат Б.", email: "munkhbat.b@example.com", phone: "88890357", district: "Баянзүрх", lines: [["everyday-leather-tote", 1, "Tan"], ["speckled-mug-set", 1]] },
  { daysAgo: 18, hour: 13, status: "cancelled", name: "Ариунаа Л.", email: "ariunaa.l@example.com", phone: "99901468", district: "Хан-Уул", lines: [["terra-vase-trio", 1]] },
];

/** Names (+ email handles) behind the generated 90-day order history for the dashboard charts. */
export const customers: [name: string, handle: string][] = [
  ["Оюунчимэг Б.", "oyunchimeg.b"], ["Ганбаатар Д.", "ganbaatar.d"], ["Сувд-Эрдэнэ М.", "suvd.m"], ["Баярсайхан Ц.", "bayarsaikhan.ts"],
  ["Нарантуяа Г.", "narantuya.g"], ["Эрдэнэбилэг С.", "erdenebileg.s"], ["Солонго Н.", "solongo.n"], ["Тэнгис Ж.", "tengis.j"],
  ["Гэрэлмаа А.", "gerelmaa.a"], ["Мөнхжин Х.", "munkhjin.kh"], ["Отгонбаяр Э.", "otgonbayar.e"], ["Цэцэгмаа Ө.", "tsetsegmaa.u"],
  ["Хүслэн Т.", "khuslen.t"], ["Бат-Очир Р.", "bat-ochir.r"], ["Ундрах В.", "undrakh.v"], ["Анударь Ш.", "anudari.sh"],
  ["Даваадорж Ү.", "davaadorj.u"], ["Сондор И.", "sondor.i"],
];
