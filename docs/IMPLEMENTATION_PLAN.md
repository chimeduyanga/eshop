# Maison — Implementation Plan (v1)

Огноо: 2026-12-18 · Эх сурвалж: `buten-prompt.pdf` (eshop — БҮРЭН PROMPT) · Төлөв: **батлуулахаар хүлээгдэж буй**

Энэ баримт бол PDF-ийн 0-р хэсгийн 3-р алхам. Код бичихээс өмнө батлагдсан байх ёстой. PDF болон энэ төлөвлөгөө зөрвөл PDF давуу (бизнесийн шаардлага), харин доорх ASSUMPTION-ууд PDF-ийн нээлттэй асуултуудыг хаана.

---

## 0. Батлагдсан шийдвэрүүд (ярилцлагаас)

| # | Шийдвэр |
|---|---|
| A1 | ХХК |
| A2 | Verify.MN бэлэн биш → `VERIFY_MN_MODE=mock`-оор хөгжүүлнэ; бодит тохиргоо Production checklist-д |
| A3 | Орлого ХХК-ийн нэрийн данс руу (Verify.MN Console-оос) |
| A4 | QPay **1%** төлөвлөгөө |
| A5 | Үлдэгдлийг эзэмшигч цэнэглэнэ; `INSUFFICIENT_BALANCE` / `SETTINGS_INCOMPLETE` → `ADMIN_ALERT_EMAIL` + dashboard |
| B1 | eBarimt v1-д (`EBARIMT_ENABLED` flag, борлуулагч батлагдтал унтраалттай) |
| B2 | НӨАТ төлөгч гэж үзнэ (нягтлан бодогчоор баталгаажуулах) |
| B3 | Үнэд НӨАТ багтсан |
| B4 | Баримт: иргэн (анхдагч, `consumerNo` 8 орон — заавал биш) / байгууллага (`customerRegNo` 7 орон — заавал) |
| B5 | Баримтын `items[]`: бараа бүр мөр + хүргэлт тусдаа мөр |
| C1 | Нөөцийн hold **30 мин**; дуусвал/цуцлавал `cancelled` + restock; нэхэмжлэхийг 24 цаг хянана |
| C2 | Хожуу төлбөр → нөөцийг атомаар дахин авна → `paid`, эс бөгөөс `paid_needs_refund` + мэдэгдэл |
| C3 | Буцаалтыг зөвхөн админ; хугацаа `[14 хоног — хуульчаар хянуулах]` |
| C4 | Хэрэглэгчийн дансны мэдээллийг DB-д хадгалахгүй; зөвхөн дүн, bankReference, шалтгаан |
| C5 | Санхүүгийн CSV export (огнооны муж) |
| D1 | UI зөвхөн монгол; бичвэр `src/lib/copy.ts`-д; барааны нэр англиар байж болно |
| D2 | Гарчгийн фонт **Literata** (Newsreader-ийн оронд) |
| D3 | Seed үнэ ≈ USD × 3,500, 1,000₮-д бөөрөнхийлсөн — **батлагдсан 2026-12-18** |
| D4 | "Gifts under **350,000₮**" (200,000₮-өөс өөрчилсөн, батлагдсан 2026-12-18); үнэгүй хүргэлт ≥ 300,000₮ |
| D5 | Зөвхөн УБ, өөрийн жолооч; стандарт 7,000₮ (2–3 хоног), шуурхай 15,000₮ (тухайн өдөр) |
| D6 | Хямдралын код v1-д байхгүй |
| E1 | Mock AI хэсгүүд репо шиг; stylist бодит, монголоор |
| E2 | Брэнд, бараа, зураг, видео — placeholder, launch-аас өмнө солино |
| E3 | Зохиомол сэтгэгдэл/статистикийг `SHOW_SAMPLE_CONTENT` flag-аар production-д нууна |
| F1 | Vercel **Pro** |
| F2 | Neon + Vercel функц Singapore (`aws-ap-southeast-1` / `sin1`) |
| F3 | Reconcile cron 5 минут тутам |
| F4 | Бага ачаалал (<1000 зочин/өдөр, <50 захиалга/өдөр) |
| F5 | Domain дараа; preview URL-аар туршина; OpenAI сарын төсвийн хязгаар |

**Нэмэлт техникийн ASSUMPTION (энэ төлөвлөгөөнд шинээр):**

| # | Шийдвэр | Шалтгаан |
|---|---|---|
| T1 | `rate_limits` хүснэгт (key, windowStart, count) — Postgres-ээр rate limit | Redis нэмэхгүй, stack өөрчлөхгүй |
| T2 | Төлбөрийн дараах ажлыг `after()`-аар, бүтэлгүйг cron-оор дахин оролдоно (`orders.confirmationEmailSentAt`, `ebarimt_receipts.status`) | PDF: durable job queue v1-д байхгүй |
| T3 | Mock горимд `/api/dev/mock-pay/[invoiceId]` — гарын үсэгтэй callback симуляц | Sandbox байхгүй; production-д 404 |
| T4 | Админ эрх олгох: `scripts/make-admin.ts <email>` (`neon_auth.user.role` мөрийн өгөгдлийг шинэчилнэ, schema-д хүрэхгүй) | UI-гүй, аюулгүй |
| T5 | `error.tsx` нэмнэ (репод байхгүй) | 9-р үеийн "error төлөв" шаардлага |

---

## 1. Архитектур

### 1.1 Хавтасны бүтэц

```
src/
  app/                    # routes (PDF 6-р хэсэг)
    (shop)/ … (account)/ … admin/ … api/
  server/                 # бизнес логик, server-only
    catalog.ts cart.ts checkout.ts payments.ts orders.ts
    admin.ts reviews.ts account.ts ebarimt.ts refunds.ts ratelimit.ts
  lib/
    env.ts                # zod-оор шалгасан env (server/public тусдаа)
    verifymn/             # client.ts (fetch), mock.ts, signature.ts, errors.ts, types.ts
    auth/                 # neon auth, requireUser, requireAdmin, safeNext
    email.ts catalog.ts utils.ts money.ts copy.ts constants.ts (STORE_NAME …)
    order-state.ts        # захиалгын state machine (цэвэр функц)
  db/                     # schema.ts, client.ts (Pool), migrations/
  components/{ui,shop,account,admin}/
  emails/
scripts/seed.ts make-admin.ts
tests/{unit,integration,e2e}/
```

### 1.2 Захиалгын state machine (`lib/order-state.ts`)

| Хаанаас | Хаашаа | Хэн / ямар замаар |
|---|---|---|
| pending | paid | **зөвхөн** `markPaid` (callback/poll/cron) |
| pending | cancelled | hold дуусах (cron), хэрэглэгч "Цуцлах", `create_failed`, админ → **restock** |
| cancelled | paid | **зөвхөн** `markPaid`-ийн хожуу төлбөрийн зам, нөөц дахин авч чадвал |
| paid | processing | админ |
| processing | shipped | админ (carrier, tracking заавал) → email |
| shipped | delivered | админ → email |
| paid / processing / shipped / delivered | partially_refunded / refunded | refund бүртгэл (дүнгээр автоматаар тодорхойлогдоно) |
| partially_refunded | refunded | refund бүртгэл |

Бусад бүх шилжилт сервер дээр татгалзана (unit + integration тест). Админ UI зөвхөн зөвшөөрөгдсөн дараагийн статусыг санал болгоно.

### 1.3 Төлбөрийн state machine (`payments.status`)

```
creating → open | create_failed
open     → paid | expired | amount_mismatch | paid_needs_refund
```
`paid_needs_refund`: нөөцгүй хожуу төлбөр, эсвэл захиалга аль хэдийн өөр нэхэмжлэхээр төлөгдсөн (давхар төлбөр).
Partial unique index: `payments(orderId) WHERE status IN ('creating','open')`.

### 1.4 Давхардал, зэрэгцээллээс хамгаалах

| Эрсдэл | Механизм |
|---|---|
| Сүүлийн барааг зэрэг авах | `UPDATE product_variants SET stock = stock - $qty WHERE id=$id AND stock >= $qty` мөр бүрд, нэг transaction; 0 мөр → rollback |
| Давхар checkout | `orders(userId, cartHash) WHERE status='pending'` partial unique; зөрчил → байгаа захиалгын pay хуудас руу |
| Давхар нэхэмжлэх | `Idempotency-Key = order-<id>-<attempt>`; timeout/5xx-д ижил key + ижил body |
| Давхар callback / callback + poll | `markPaid` transaction: `SELECT … FROM payments WHERE invoiceId=$1 FOR UPDATE` → `UPDATE orders SET status='paid' WHERE id=$1 AND status='pending' RETURNING` → 0 мөр бол юу ч хийхгүй; `payment_events`-д бүртгэнэ |
| Verify-г хэт олон дуудах | `UPDATE payments SET lastCheckedAt=now() WHERE id=$1 AND (lastCheckedAt IS NULL OR lastCheckedAt < now() - interval '3 seconds') RETURNING` — ялсан хүсэлт л Verify руу GET хийнэ |
| Хуурамч callback | HMAC-SHA256 (одоогийн + өмнөх нууц), `timingSafeEqual`, `t` ±5 мин; дараа нь заавал GET-ээр баталгаажуулна; `status=PAID` **ба** `amount = orders.totalMnt` |
| Хуурамч success | `/checkout/success` зөвхөн DB төлөвийг уншина (шаардлагатай бол throttled GET) |

### 1.5 Verify.MN client (`lib/verifymn/`)
- `server-only`, `fetch` + `AbortSignal.timeout` (нэхэмжлэх үүсгэх 10с, callback доторх GET 1.5с).
- Алдааг `code` талбараар ангилсан typed error: `VALIDATION_FAILED, UNAUTHORIZED, INSUFFICIENT_BALANCE, SCOPE_NOT_ALLOWED, IP_NOT_ALLOWED, SETTINGS_INCOMPLETE, IDEMPOTENCY_IN_PROGRESS, IDEMPOTENCY_CONFLICT, THIRD_PARTY, RESULT_UNKNOWN, RATE_LIMITED`.
- Retry бодлого: timeout/5xx/`IDEMPOTENCY_IN_PROGRESS` → exponential backoff, ≤3 оролдлого, ижил key/body. `INSUFFICIENT_BALANCE`/`SETTINGS_INCOMPLETE` → retry хийхгүй, админд яаралтай email (1 цагт нэг удаа throttle).
- `mock.ts` нь ижил interface-тэй; invoice-ийг DB-ийн тусдаа хүснэгтэд (`mock_invoices`, зөвхөн dev) хадгална. `env.ts`: `VERCEL_ENV=production` үед `VERIFY_MN_MODE=mock` бол апп эхлэхгүй.
- Callback-ийн гарын үсгийн мөр: Next route handler-ийн `request.url`-аас path+query-г **decode хийлгүй** авна. Next URL-ийг дахин encode хийдэг эсэхийг 5-р үед percent-encoded тестээр баталгаажуулна (Open Risk R9).

### 1.6 Cron (`/api/cron/reconcile`, 5 мин тутам, `Authorization: Bearer CRON_SECRET`)
1. `open` төлбөр бүрийг throttled GET-ээр шалгана → `markPaid` эсвэл `expiresAt` өнгөрсөн бол эцсийн GET → `expired`.
2. `holdExpiresAt < now()` бүхий `pending` захиалга → `cancelled` + restock (нэхэмжлэх `open` хэвээр хянагдана).
3. Бүтэлгүй баталгаажуулах email / eBarimt (`RESULT_UNKNOWN`-ийг ижил key-гээр, 24 цагийн дотор) дахин оролдоно.
4. Алдааг `payment_events`-д → админ dashboard-ийн "төлбөрийн алдаа" жагсаалт.
Нэг ажиллалт ≤ 50 төлбөр, давхар ажиллалтаас `pg_try_advisory_lock`-оор хамгаална.

---

## 2. Үе шатууд

Үе бүрийн төгсгөлд тайлан: **юу хийгдсэн · юу ажилласан · юу шалгагдсан (командын гаралттай) · юу алгасагдсан/эрсдэл · танаас шаардлагатай зүйл**. Дараагийн үе рүү таны "тийм"-ээр шилжинэ.

### Үе 0 — Scaffold, баталгаажуулалт · шалгуур: `build`, `lint`, `tsc` цэвэр
1. **Docs шалгалт (санах ойгоор биш):** npm дээрх бодит хувилбарууд (next, react, tailwind, drizzle, @neon/auth, @imagekit/next, openai, @fingerprint/*, resend, zod); `node_modules/next/dist/docs/` (cacheComponents, partialPrefetching, proxy.ts, `after`, `use cache`); Literata-ийн Ө/Ү глиф; Verify.MN `openapi.json` + `llms.txt` дахин уншиж PDF-ийн 3-р хэсэгтэй тулгах (үлдэгдлийн API байгаа эсэх); Vercel Pro cron давтамж, Hobby-ийн арилжааны хязгаар; эталон репод хандалт.
   Зөрүү гарвал тайландаа жагсааж, stack өөрчлөх бол **таны зөвшөөрөл авна**.
2. `create-next-app` (TS, App Router, `src/`, npm), `git init`.
3. Tailwind 4, shadcn (`base-nova`), oklch theme token-ууд (PDF 7-р хэсэг), footer-ийн `dark` scope, Geist + Geist Mono + Literata (`cyrillic`, `cyrillic-ext`).
4. `lib/env.ts` (zod), `.env.example` (утгагүй), `server-only`.
5. Шалгалт: `npm run build && npm run lint && npx tsc --noEmit`.

**Танаас:** юу ч шаардлагагүй.

### Үе 1 — Schema, migration, seed · шалгуур: seed-ийг хоёр удаа ажиллуулахад ижил үр дүн
1. Drizzle schema: PDF 8-р хэсгийн бүх хүснэгт + `payments, payment_events, refunds, ebarimt_receipts, rate_limits, mock_invoices`. `neon_auth.user`-ийг зөвхөн уншихаар зарлаж, drizzle-kit `schemaFilter`-ээр migration-оос хасна.
2. Migration: `pg_trgm`, `searchTsv` (generated, `simple` config, A/B/C жин) + GIN, trgm индекс, CHECK (`stock ≥ 0`, `qty > 0`, `rating 1–5`), orders identity 1001-ээс, partial unique индексүүд (1.3, 1.4).
3. Мөнгө: `*Mnt integer`, нийлбэрт `::bigint`. `lib/money.ts` — `formatMnt(1250000) → "1,250,000₮"`.
4. `scripts/seed.ts`: тогтмол PRNG (mulberry32), 6 ангилал, 12 бараа (PDF-ийн жагсаалт, variant-ууд), бараа бүрд 3–6 review, ~90 хоногийн захиалга (`@example.com`), `--reset` нь зөвхөн апп-ын хүснэгтүүдийг truncate. `VERCEL_ENV=production` үед ажиллахаас татгалзана.
5. **Үнийн хүснэгтийг танд батлуулна** (D3) — батлахаас өмнө seed-ийг эцэслэхгүй.
6. Шалгалт: seed ×2 → гол хүснэгтүүдийн checksum тэнцүү.

**Танаас:** Neon бүртгэл, Singapore бүсэд project; `DATABASE_URL`, `DATABASE_URL_UNPOOLED`-ийг `.env`-д өөрөө хийх; тест branch (`DATABASE_URL_TEST`).

### Үе 2 — Auth, proxy.ts, эрх · шалгуур: эрхгүй хэрэглэгч admin, бусдын захиалга руу орж чадахгүй
1. Neon Auth (email+нууц үг ≥8, Google, email OTP-оор сэргээх), `/api/auth/[...path]`.
2. Auth хуудсууд: 2 баганатай (зураг + эшлэл).
3. `proxy.ts`: зөвхөн redirect (`/account/*`, `/wishlist`, `/checkout/*`, `/admin/*`, `neon_auth_session_verifier`).
4. `requireUser()` / `requireAdmin()` — хуудас, action, route handler бүрт; `safeNext()` зөвхөн `/`-оор эхэлсэн, `//`-гүй дотоод path.
5. `scripts/make-admin.ts` (T4).
6. Тест (Playwright + integration): зочин → sign-in redirect; user → `/admin` 404; user A → user B-ийн `/account/orders/[id]` 404; `?next=https://evil.com` → `/`.
   **Тэмдэглэл (2-р үе):** `cacheComponents` асаалттай үед хүсэлтийн үеийн `notFound()` нь shell илгээгдсэний дараа ажилладаг тул HTTP статус `200` + `noindex` хэвээр үлдэнэ (Next docs `loading.md#status-codes`). Тестүүд статус кодыг биш, агуулга огт ирэхгүй байгааг шалгана.

**Танаас:** Neon Auth асаах, Google OAuth client (Google Cloud Console), `NEON_AUTH_*`-ийг `.env`-д.

### Үе 3 — Catalog, хайлт, бараа, нүүр · шалгуур: filter URL-ээр сэргэнэ
1. `server/catalog.ts`: `'use cache'` + `cacheTag('products')` + `cacheLife('hours')`; зөвхөн `active`.
2. Header (sticky blur, цэс, live combobox хайлт, mobile sheet), footer (espresso, "Secure payments by QPay (Verify.MN)").
3. Нүүр: scroll-оор удирдах hero видео (өдөр→шөнө, 200svh, reduced-motion), 4 давуу тал, 6 ангилал, онцлох 4, Gift Edit, stylist teaser, 3 сэтгэгдэл (E3 flag).
4. `/products`, `/categories/[slug]`: filter (ангилал, үнэ, өнгө, хэмжээ, үнэлгээ, нөөцтэй), sort, chip, 9/хуудас — бүгд URL search params.
5. `/products/[slug]`: gallery + HLS видео (mp4 fallback), өнгө→зураг, хэмжээний validation, accordion, review блок, 4 төстэй бараа.
6. Хайлт: FTS (`simple`) + trgm similarity (нэр, ангилал, өнгө).
7. `not-found.tsx` ("Энэ өрөө хоосон байна").
8. Тест: filter-тэй URL-ийг шинээр ачаалахад ижил үр дүн; кирилл хайлт.

**Танаас:** ImageKit бүртгэл, `NEXT_PUBLIC_IMAGEKIT_*`, `IMAGEKIT_PRIVATE_KEY`.

**Тэмдэглэл (3-р үе, 2026-12-18):** ImageKit-гүйгээр дуусгасан — каталогийн зураг `public/placeholders/*.svg` (`node scripts/gen-placeholders.ts`-аар үүсгэсэн өөрийн зураг). ImageKit 6-р үеийн admin upload-д заавал. Hero видеоны оронд scroll-оор өдөр→шөнө болдог CSS өрөө (лицензтэй видео гарахад солино, E2). Сагсны товч 4-р үе хүртэл toast л харуулна. **Шинэчлэл (2026-12-20):** багшийн зөвшөөрлөөр хичээлийн зураг (`public/images/*.webp`) болон hero видео (`public/video/`) орсон; SVG placeholder-ууд устсан.

### Үе 4 — Сагс, wishlist, compare · шалгуур: зочны сагс нэвтрэхэд нэгтгэгдэнэ
1. Сагс: httpOnly `cart_id` cookie (30 хоног, `sameSite=lax`); cookie-оор зөвхөн эзэнгүй сагс; нэвтэрсний дараа нэг SQL statement-ээр нэгтгэх (мөр бүр ≤99).
2. Drawer + `/cart`, үнэгүй хүргэлтийн progress (300,000₮), optimistic + rollback, хоосон төлөв, "Complete the look".
3. Wishlist: нэвтрэлт шаардана, optimistic toggle.
4. Compare: toggle → tray (2–4, localStorage) → `/compare` хүснэгт + client-side "AI summary" (mock).
5. Тест: зочин 2 бараа нэмэх → нэвтрэх → хэрэглэгчийн сагсанд 2 бараа, давхардвал тоо нийлнэ, ≤99.

**Тэмдэглэл (4-р үе, 2026-12-18):** Нэгтгэлт `src/db/cart-merge.ts` (нэг SQL, guest сагсыг устгасан тохиолдолд л мөр нэмнэ → давтагдвал хоёр дахин нэмэгдэхгүй); PGlite дээр 5 unit тест. Сагсны төлөвийг серверийн цагийн тэмдэг (`at`)-ээр optimistic/серверийн хариуг эрэмбэлнэ. "Төлбөр төлөх" товч 5-р үе хүртэл идэвхгүй. Compare-ийн "AI дүгнэлт" нь өгөгдлөөс гаргасан mock ("жишээ" тэмдэгтэй).

### Үе 5 — Checkout, Verify.MN, callback, cron · шалгуур: заавал тестүүд ногоон
1. `lib/verifymn/*` (1.5) + mock + `/api/dev/mock-pay` (T3).
2. `/checkout`: нэр, утас (8 орон), УБ дүүрэг/хороо, дэлгэрэнгүй хаяг, хүргэлт (стандарт/шуурхай), eBarimt (иргэн/байгууллага), дүнгийн задаргаа (НӨАТ багтсан гэж тэмдэглэнэ).
3. `server/checkout.ts` `createOrder`: сагсыг DB-ээс дахин үнэлэх → 100 – 100,000,000₮ шалгах → нэг transaction (нөөц, захиалга, items snapshot, event, `payments(creating)`) → transaction-ы гадна нэхэмжлэх → `open` эсвэл `create_failed` + restock + ойлгомжтой алдаа. `description = "Maison ORD-<id>"`.
4. `/checkout/pay/[orderId]`: QR, банкны аппын deeplink (mobile), дүн, ORD дугаар, «БАТУ МАЙНД» тайлбар, countdown (hold), "Төлбөр шалгах", "Цуцлах".
5. `/api/payments/[orderId]/status`: эзэмшил, rate limit, throttled Verify GET; client 3с тутам, `visibilitychange`-д зогсоно.
6. `/api/verify/qpay/callback` (GET): гарын үсэг → DB тулгалт → GET → `markPaid` → 200 (<3с); шалгаж чадаагүй бол 503. Email/eBarimt `after()`-д. Log-д нууц, бүтэн signature бичихгүй.
7. `server/payments.ts` `markPaid` (1.4) + хожуу төлбөр (C2); low-stock мэдэгдэл **зөвхөн paid-ийн дараа**.
8. `/api/cron/reconcile` (1.6), `vercel.json` cron.
9. `/checkout/success` (DB-ээс), `/checkout/cancel`, `/account/orders`-д "Төлбөр үргэлжлүүлэх".
10. **Заавал тестүүд** (Vitest + Neon тест branch, Verify client mock; Playwright):
    - сүүлийн 1 барааг 2 хэрэглэгч зэрэг авах → яг 1 амжилттай
    - нэг callback ×2, callback + poll зэрэг → `order_events`-д нэг `paid`, нэг email
    - буруу / 6 мин хуучин signature → 401; хуучин нууцаар → хүлээн авна; дүн зөрөх → `amount_mismatch`, paid биш
    - callback ирэхгүй → poll болон cron тус тусдаа `paid` болгоно
    - нэхэмжлэх үүсгэх timeout → ижил key-гээр дахин, нэхэмжлэх 1
    - hold дуусах; хэрэглэгч цуцлах; хожуу төлбөр нөөцтэй → paid, нөөцгүй → `paid_needs_refund`
    - Verify 5xx / timeout бүрэн → `create_failed`, нөөц сэргэсэн, ойлгомжтой алдаа
    - percent-encoded query-тэй callback-ийн signature зөв шалгагдана
    - cartHash: ижил сагсаар 2 checkout → 1 захиалга

**Танаас:** `VERIFY_MN_CALLBACK_SECRET`, `CRON_SECRET`-ийг `.env`-д (mock горимд туршилтын утга); Vercel Pro project (preview deploy + cron).

**Тэмдэглэл (5-р үе, 2026-12-18):**
- **R9 бодитоор илэрсэн, шийдсэн.** Next нь route handler-т query-г дахин угсарч өгдөг (`:` → `%3A`, `%20` → `+`), тиймээс Verify.MN-ийн өөрийн жишээ (`paidAt=…T06:31:02`) хүртэл 401 авах байсан. `next.config.ts`-д `skipProxyUrlNormalize: true`; `proxy.ts` callback-ийн замд түүхий path+query-г `x-maison-raw-url` header-т (үргэлж дарж) дамжуулна; route гарын үсэг болон `invoiceId`-г тэр мөрөөс уншина. E2E-ээр батлагдсан. Үлдэх хязгаар: түүхий `'` тэмдэгтийг WHATWG URL `%27` болгодог — Verify.MN-ийн нэмдэг параметрүүдэд байхгүй.
- Төлбөрийн логик (`server/checkout.ts`, `payments.ts`, `reconcile.ts`) DB болон Verify client-ийг параметрээр авна → PGlite + жинхэнэ migration дээр тестлэгдэнэ. Neon тест branch (`DATABASE_URL_TEST`) байхгүй тул "зэрэг худалдан авалт" тест PGlite дээр (транзакцууд дараалж ажилладаг) — нөхцөлт `UPDATE … WHERE stock >= qty` нь Postgres-ийн мөрийн түгжээгээр мөн адил хамгаалагдана.
- `env.ts` хэсэгчилсэн (payments/media/ai/email), ашиглах үедээ шалгана — OpenAI/Resend хоосон байхад апп унахгүй.
- ASSUMPTION: үнэгүй хүргэлт (≥300,000₮) зөвхөн стандарт хүргэлтэд; шуурхай үргэлж 15,000₮. Сагсыг төлбөр төлөгдсөний дараа л цэвэрлэнэ (цуцалбал бараа сагсанд үлдэнэ).
- Захиалгын email (9-р үе), eBarimt (6-р үе) одоогоор `onOrderPaid`-д лог л бичнэ; cron-д тэдгээрийн retry-ийн байр бэлэн.

### Үе 6 — Admin, refund, eBarimt · шалгуур: статусын буруу шилжилт татгалзагдана
1. Dashboard: 30 хоногийн Revenue/Orders/AOV (+% өмнөх 30-тай), Low stock, 30/90 хоногийн area chart (recharts), top 5, сүүлийн 6, **төлбөрийн алдааны жагсаалт**, Verify.MN үлдэгдлийн анхааруулга.
2. Products жагсаалт + editor (AI бичвэр mock, ImageKit signed upload ≤10MB/≤100MB, variant хүснэгт, давхардал/хослолын алдаа, SEO preview, sticky save, Archive) — нэг transaction, `revalidateTag('products')`.
3. Orders: tab, хайлт, дэлгэрэнгүй, state machine-д тулгуурласан fulfillment, бодит илгээлтийн дараа л "email илгээсэн" event, Resend confirmation.
4. Refund dialog: "Энэ товч мөнгө шилжүүлэхгүй" анхааруулга; дүн, bankReference (unique), шалтгаан; захиалгын мөрийг `FOR UPDATE`, үлдэгдлээс хэтрэхгүй; мөр сонгож restock; email.
5. eBarimt (`server/ebarimt.ts`): paid-ийн дараа олгох (lottery/qrData-г эхний хариунаас шууд хадгалах), цуцлах, хэсэгчилсэн буцаалтад цуцлаад үлдсэн дүнгээр дахин олгох, `RESULT_UNKNOWN` → ижил key.
6. Inventory: мөрөнд засах (blur дээр хадгална), "Low stock only".
7. CSV export (C5): QPay хураамжийг `ceil(total × 1%) + 50₮`-ээр тооцоолсон гэж тэмдэглэнэ.
8. Тест: бүх хориотой шилжилт (жишээ нь pending→shipped, админ →paid) татгалзах; refund > үлдэгдэл татгалзах; давхар bankReference татгалзах; eBarimt RESULT_UNKNOWN ижил key.

**Тэмдэглэл (6-р үе, 2026-12-18):**
- **Төлөвлөгөөнөөс зөрсөн (5-р алхам):** Verify.MN-ийн баримт (`docs/ebarimt-receipt.md`) lottery/qrData-г **хадгалахыг хориглодог** тул хадгалахгүй — `deliver` callback-аар хэрэглэгчид шууд дамжуулна (9-р үеийн email). Одоохондоо `deliver` нь "хүргэгдээгүй" гэж лог бичнэ (утгыг биш). Хүснэгтийн багана null хэвээр (migration хийхгүйн тулд).
- eBarimt: `issueReceipt` / `reissueAfterRefund` / `settleReceipt` / `retryReceipts` (cron). Body нь мөр + захиалгын snapshot-оос детерминистикаар үүснэ → ижил key-д byte-ийн хувьд ижил body. 24 цагаас хэтэрсэн `unknown` → `failed` (консолоос шалгана); `IDEMPOTENCY_CONFLICT` + `ddtd` → issued (`LOTTERY_LOST`). Баримт олгогдож дуусаагүй үед буцаалт бүртгэвэл буцаалт хадгалагдаж, баримтыг cron/«Баримт дахин олгох» дараа нь цуцлаад дахин олгоно. Mock горимд баримт санах ойд (сервер дахин асахад алга болно).
- Админ `pending → cancelled` нь барааг агуулахад буцаана. Refund нь `FOR UPDATE`, restock нь `restocked_qty ≤ qty`, бүгд нэг транзакцад.
- "Resend confirmation" товч, "email илгээсэн" event, буцаалтын email — 9-р үед (Resend). Admin-д mock AI текст (`draftProductCopy`) — жинхэнэ AI 8-р үед.
- `paid_needs_refund` / `amount_mismatch` төлбөрүүд самбар болон захиалгын хуудсанд "банкаар гараар буцаана" гэж харагдана.
- CSV: `/api/admin/export?from&to` (УБ өдрөөр, ≤1 жил, BOM, Excel формула хамгаалалт).
- ASSUMPTION: захиалгын жагсаалт сүүлийн 500-г клиент талд шүүнэ; хүргэгчийн жагсаалт чөлөөт текст + санал (Монгол шуудан, Өөрийн хүргэлт, UBCab).

### Үе 7 — Review, account · шалгуур: зөвхөн delivered-д review
1. Review: delivered захиалгатай бараанд, нэг удаа (upsert), "Бат-Эрдэнэ Д." хэлбэрийн нэр, rating дахин тооцох.
2. Account: зүүн nav, нэр засах, сүүлийн хаяг, сүүлийн 2 захиалга, "AI conversations" хоосон блок, захиалгын дэлгэрэнгүй (timeline, тусламж, "Сэтгэгдэл бичих").
3. Account устгах (dialog → signOut → `neon_auth.user` мөр устгах; захиалга `userId=null`); legal хуудсыг UI-тай нийцүүлэх.
4. Тест: delivered биш захиалгатай хэрэглэгч → review татгалзана.

**Тэмдэглэл (7-р үе, 2026-12-19):**
- Review-ийн эрх (`src/server/reviews.ts`): захиалгад `delivered` event байх **ба** статус `refunded` биш (бүрэн буцаагдсан бол хориглоно, `partially_refunded` зөвшөөрнө). Нэг хэрэглэгч/бараанд нэг review — дахин илгээвэл засна. Rating нь транзакц дотор дахин тооцогдоно (1 орон).
- Нэр «Нэр О.» (`authorDisplayName`): "Дорж Бат-Эрдэнэ" → "Бат-Эрдэнэ Д."; нэг үгтэй бол хэвээр.
- Бүртгэл устгах: «УСТГАХ» гэж бичиж баталгаажуулна → `signOut` → `neon_auth.user` мөр устгана. Сагс, wishlist, **review** cascade-аар устаж, холбогдох барааны rating дахин тооцогдоно. Захиалга, буцаалт `user_id = null`-тэй нягтлан бодох бүртгэлд үлдэнэ. Админ өөрийгөө устгах боломжгүй.
- Legal хуудас одоогоор байхгүй — 9-р үед үүсгэхдээ устгах dialog-ийн текст (юу устах, юу үлдэх)-тэй нийцүүлнэ.
- Захиалгын хуудасны `<title>` статик ("Захиалга") — эзэмшлийг шалгахаас өмнө захиалгын дугаар HTML-д гарахгүй.
- ASSUMPTION (E2): `SUPPORT_EMAIL` / `SUPPORT_PHONE` (`src/lib/constants.ts`) түр утга.
- **Засвар:** Drizzle нь нэг хүснэгтийн select-ийн жагсаалтад `${products.id}`-г `"id"` гэж (хүснэгтгүй) бичдэг тул correlated subquery дотор дотоод хүснэгтийн `id`-тэй холбогдож байв (захиалгын карт "0 ширхэг", админы жагсаалтын тоо зэрэг). Бүх ийм subquery-д `"products"."id"` / `"orders"."id"` / `"categories"."id"`-г шууд бичсэн.

### Үе 8 — Stylist, mock AI · шалгуур: эрхийн хязгаар зэрэгцээ хүсэлтэд хэтрэхгүй
1. `/api/chat`: OpenAI Responses API stream, моделийг docs-оос шалгаж нэг constant-д; low reasoning, max 2000; catalog + сүүлийн 10 захиалга instructions-д; tools `show_products`, `show_order` (strict), ≤3 round; NDJSON; `x-credits-left`; монголоор хариулах заавар.
2. Fingerprint: visitor ID-г сервер eventId-аас; bot/replay хаах; өдөрт 3 мессеж атомын upsert (`… WHERE count < 3 RETURNING`), OpenAI алдвал буцаана.
3. UI: хөвөгч товч, mobile бүтэн дэлгэц, chip, typing dots, бараа/захиалгын карт.
4. Mock: visual search, "Generate with AI", "Reindex embeddings", review summary.
5. Тест: нэг visitor-оос 10 зэрэг хүсэлт → яг 3 амжилттай.

**Танаас:** `OPENAI_API_KEY` (төсвийн хязгаартай), Fingerprint keys.

**Тэмдэглэл (8-р үе, 2026-12-20):**
- `AI_MODE=mock|live` (анхдагч mock). Mock: OpenAI дуудахгүй, каталогоос түлхүүр үг + төсвөөр (₮, «мянга», «сая», «к») хариулна, толгойд «Жишээ горим» гэж бичнэ. Fingerprint түлхүүргүй үед хөтөч `mock_<uuid>` id үүсгэнэ. Production-д mock болон Fingerprint-гүй горимыг `aiEnv` хориглоно (чат 503).
- Модель: `gpt-6.2-sol` (`src/lib/ai.ts`, developers.openai.com/api/docs/models-оос 2026-12-19 шалгасан; ASSUMPTION — хямд нь `gpt-6-luna`). `reasoning.effort: low`, `max_output_tokens: 2000`, tool ≤3 round, `store: true` (`previous_response_id`-д хэрэгтэй).
- Эрх: өдөрт 3 мессеж, **Улаанбаатарын өдрөөр**; `INSERT … ON CONFLICT DO UPDATE … WHERE count < 3 RETURNING` нэг statement-аар, моделийг дуудахаас өмнө. Модель эхлэхгүй бол кредит буцаана. Live горимд нэмэлтээр IP-д цагт 30. Cron 7 хоногоос хуучин мөрийг устгана.
- Fingerprint: `source=device`, `replayed` биш, rule `block` биш, ≤5 мин, `bot=not_detected` (Bot Detection асаалттай байх ёстой) → visitor id; бусад үед 403. Агентыг зөвхөн чат нээхэд ачаална.
- Яриа серверт хадгалагдахгүй (бүртгэлийн «AI яриа» блок хоосон + «Стилистээс асуух» товч).
- Mock: зургаар хайх (`/search/visual`, зураг төхөөрөмжөөс гарахгүй), «Embeddings шинэчлэх» (админ → бараа), сэтгэгдлийн «AI дүгнэлт» (≥3 сэтгэгдэл), «Generate with AI» 6-р үеэс. Бүгд «жишээ» тэмдэгтэй.
- Шалгуур: e2e-д бодит Neon дээр нэг visitor-оос 10 зэрэг хүсэлт → яг 3 нь 200, 7 нь 402; unit-д PGlite дээр мөн адил.

### Үе 9 — Email, legal, SEO, төлвүүд, mobile · шалгуур: утас, desktop дээр шалгасан
1. React Email (монгол, нэг layout): баталгаажуулалт, shipped (tracking), delivered, refunded; админд low-stock, төлбөрийн анхааруулга; `@example.com` руу илгээхгүй.
2. Legal ноорог: terms (AI хэсэгтэй), privacy (бодит урсгал: Neon, Vercel, ImageKit, OpenAI, Fingerprint, Resend, Verify.MN), shipping-returns — Хэрэглэгчийн эрхийг хамгаалах тухай, Хүний хувийн мэдээлэл хамгаалах тухай хуульд нийцүүлсэн, `[хаалтанд]`, "хуульчаар хянуулах".
3. SEO: `generateMetadata`, OG зураг, admin `noindex`.
4. `loading.tsx` (account, admin skeleton), хоосон төлөв, `error.tsx` (T5).
5. Playwright: 390px болон 1440px viewport дээр гол урсгалууд + screenshot.

**Танаас:** Resend бүртгэл, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_ALERT_EMAIL`.

**Тэмдэглэл (9-р үе, 2026-12-20):**
- Email: `email_messages` хүснэгт (migration `0002`, dev Neon-д хэрэгжүүлсэн) — имэйл бүр нэг `key`-тэй, илгээхээс ӨМНӨ мөр бичигдэж, Resend-д ижил Idempotency-Key явна → давхар trigger, crash, retry давхар илгээхгүй. Бие (body) хадгалахгүй, зөвхөн хэнд/төрөл/төлөв. Алдвал cron (`/api/cron/reconcile`) 2 мин тутам ≤5 удаа дахин оролдоно.
- Trigger: төлбөр → баталгаажуулалт + low-stock (админд, бараа тус бүр өдөрт 1) + И-баримт; админ shipped/delivered → имэйл (`after()`); буцаалт → имэйл; cron → дутуу баталгаажуулалт нөхөх, төлбөрийн асуудал, Verify.MN үлдэгдэл/тохиргооны анхааруулга. Админ захиалгын хуудсанд «Имэйл» карт + «Дахин илгээх».
- **И-баримтын имэйлийг дахин илгээх боломжгүй**: сугалааны дугаар/QR хадгалагддаггүй (Verify.MN-ийн шаардлага) — алдвал мөр «cannot be rebuilt» болж хаагдана; хэрэглэгч ebarimt.mn-ээс ДДТД-ээр харна.
- `RESEND_API_KEY` хоосон бол имэйл «skipped» гэж бүртгэгдэнэ (апп унахгүй); production-д `emailEnv` шаардана. `@example.com`, `.test`, `.invalid`, `localhost` руу хэзээ ч илгээхгүй.
- Legal: `/legal/terms|privacy|shipping-returns` (`src/lib/legal.ts`) — **ноорог**, `[хаалт]`-ыг тодруулж харуулна, «хуульчаар хянуулах» баннер. Footer, бүртгүүлэх, checkout, барааны хуудаснаас холбосон.
- SEO: `sitemap.xml` (use cache, tag products), `robots.txt` (preview орчинд бүгдийг хаана), OG зураг `public/og.png` (`node scripts/gen-og.mjs`; SVG бараанд fallback), canonical, account/auth `noindex`.
- `error.tsx` (shop, admin) + `global-error.tsx` — Next 16-ийн `retry` prop. Gotcha: `generateStaticParams`-тай хуудас ч `params`-ийг `<Suspense>` дотор await хийх ёстой — `revalidateTag("products")`-ийн дараах дахин үүсгэлт params-гүй явдаг (legal хуудсанд илэрч зассан).
- Шалгалт: 122 unit, 61 e2e (390px, 1440px screenshot-той).

### Үе 10 — CI, production checklist · шалгуур: доорх бүгд
1. GitHub Actions: lint, tsc, Vitest (Neon тест branch), Playwright.
2. Production checklist-ийг алхам бүрээр гүйцэтгэх заавар (`docs/LAUNCH.md`): Verify.MN төсөл, брэнд, QPay, данс, 1% төлөвлөгөө, үлдэгдэл, callback нууц, eBarimt борлуулагч, Resend domain, Google OAuth, Neon Auth trusted domain, OpenAI хязгаар, Fingerprint Bot Detection, cron, legal хянуулах, placeholder контент солих, `SHOW_SAMPLE_CONTENT=false`.
3. **Бодит 100₮-ийн туршилт** (та өөрөө): preview deploy дээр `VERIFY_MN_MODE=live` → төлөх → callback, paid, email, eBarimt шалгах → бүртгэлийн хамт тайлан.

**Тэмдэглэл (10-р үе, 2026-12-20):**
- `.github/workflows/ci.yml`: `check` (lint, typecheck, unit — нууцгүй) + `e2e` (Neon `create-branch-action@v6`, `get_auth_url: true`, 1 хоногийн `expires_at` → migrate → build → Playwright → `delete-branch-action@v3`). Cookie/callback/cron нууцыг ажиллах бүрт санамсаргүй үүсгэнэ. `NEON_PROJECT_ID` тохируулаагүй бол e2e алгасагдана. Git суулгаагүй тул GitHub дээр **хараахан ажиллуулаагүй**.
- Neon баримтаас: branch нь `neon_auth`-ийн хэрэглэгчидтэйгээ хуулагдаж, өөрийн Auth URL-тай болно; localhost анхдагчаар зөвшөөрөгдсөн (production-д унтраах).
- `npm run check:launch` (`scripts/check-launch.ts`): production env-ийг `env.ts`-ийн схемүүдээр (VERCEL_ENV=production гэж) + DB/auth, https, `SHOW_SAMPLE_CONTENT`, placeholder, legal `[хаалт]`-ыг шалгана; зөвхөн нэр хэвлэнэ.
- `docs/LAUNCH.md`: алхам бүрийн заавар, 100₮-ийн туршилтын хуудас (preview дээр Deployment Protection callback-ийг хаадаг, `NEXT_PUBLIC_APP_URL` нь preview-ийн өөрийн https домэйн байх ёстой).

---

## 3. Танаас шаардлагатай зүйлс (үеэр)

| Үе | Зүйл |
|---|---|
| 1 | Neon project (Singapore), DB URL-ууд; үнийн жагсаалтыг батлах |
| 2 | Neon Auth, Google OAuth |
| 3 | ImageKit |
| 5 | Vercel Pro project; cron/callback нууцууд |
| 8 | OpenAI (төсвийн хязгаар), Fingerprint |
| 9 | Resend + domain, админ email |
| 10 | Verify.MN бүх тохиргоо, eBarimt борлуулагч, 100₮ туршилт, хуульч |

Нууц утгыг та `.env`-д өөрөө хийнэ — чатад бүү оруул.

## 4. Open Risks (Spec Summary-ээс)
R1 Sandbox байхгүй · R2 Үлдэгдэл дуусвал борлуулалт зогсоно · R3 Гар буцаалт · R4 Хожуу төлбөр нөөцгүй · R5 Контентын лиценз · R6 «БАТУ МАЙНД» итгэл · R7 НӨАТ/eBarimt бүртгэл · R8 Vercel IP солигддог (IP allowlist бүү асаа) · R9 Next URL encode ба signature · R10 Хувилбар/моделийн нэр · R11 Эталон репод хандалт · R12 Үлдэгдлийн API · R13 Legal ноорог · R14 Фонт солилт.
