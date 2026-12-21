# Maison — Нээлтийн (production) заавар

Энэ заавар дэлгүүрийг бодит хэрэглэгчид нээхийн өмнө **дарааллаар нь** хийх алхмуудыг агуулна. Алхам бүрийн ард ☐ тэмдэг бий — хийснээ тэмдэглэнэ.

> **Нууцын дүрэм:** түлхүүр, нууц утгыг зөвхөн Vercel / GitHub-ийн тохиргоонд эсвэл өөрийн `.env`-д оруулна. Чат, имэйл, тасалбар, скриншотод бүү оруулна. Алдсан гэж сэжиглэвэл тэр даруй шинээр үүсгэж солино (§ 12).

`[шалгах]` гэж тэмдэглэсэн хэсэг нь тухайн үйлчилгээний цэс, нэр томьёо өөрчлөгдсөн байж болзошгүйг илэрхийлнэ. Тухайн үйлчилгээний албан ёсны баримт бичигтэй тулгаж хийнэ.

---

## 0. Дараалал товчоор

1. Домэйн, Vercel Pro (§ 1)
2. Neon: production branch, migration, Neon Auth, Google (§ 2)
3. Verify.MN: QPay, данс, 1%, үлдэгдэл, түлхүүр, И-баримт (§ 3)
4. Resend (§ 4) · OpenAI (§ 5) · Fingerprint (§ 6) · ImageKit (§ 7)
5. Контент, хууль эрх зүй (§ 8)
6. GitHub Actions (§ 9)
7. **Preview дээр бодит 100₮-ийн туршилт** (§ 10)
8. `npm run check:launch` → 0 алдаа (§ 11) → нээлт

---

## 1. Домэйн ба Vercel

- ☐ Домэйн худалдаж авна (жишээ нь `maison.mn`). Энэ заавар цаашид `https://ДОМЭЙН` гэж нэрлэнэ.
- ☐ Vercel дээр **Pro** төлөвлөгөө идэвхжүүлнэ. Hobby арилжааны зориулалтаар ашиглахыг хориглодог бөгөөд cron-ийг 5 минут тутам ажиллуулах боломжгүй.
- ☐ GitHub repo-гоо Vercel project-д холбоно (§ 9-ийн 1–2 алхмыг эхэлж хийнэ).
- ☐ Project → Settings → Domains: `ДОМЭЙН` (Production) нэмж, DNS бичлэгийг Vercel-ийн зааврын дагуу тохируулна.
- ☐ Тест хийх тогтмол хаяг: `staging` git branch-д `staging.ДОМЭЙН` домэйн оноож өгнө (Domains → Git Branch). 100₮-ийн туршилт энэ хаяг дээр явагдана (§ 10).
- ☐ Region: `vercel.json`-д `sin1` (Сингапур) гэж заасан бөгөөд Монголд хамгийн ойр байршил. Neon-ий бүсийг мөн ойролцоо (жишээ нь AWS Singapore) сонгоно.
- ☐ Cron: `vercel.json`-д `/api/cron/reconcile` 5 минут тутам ажиллахаар тохируулсан. Энэ нь хугацаа дууссан захиалга, алдсан callback, И-баримт, имэйлийн давталтыг гүйцээнэ. Vercel тухайн хүсэлтэд `Authorization: Bearer <CRON_SECRET>` толгойг өөрөө нэмж илгээнэ.
- ☐ Environment Variables-ийг **Production** болон **Preview** орчинд тус тусад нь оруулна (доорх хүснэгт). Preview нь production-ийн өгөгдлийн сан, түлхүүрийг ашиглах ёсгүй.

| Хувьсагч | Production | Preview (staging) |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://ДОМЭЙН` | `https://staging.ДОМЭЙН` |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Neon `main` branch | Neon `staging` branch |
| `NEON_AUTH_BASE_URL` | `main`-ийн Auth URL | `staging`-ийн Auth URL |
| `NEON_AUTH_COOKIE_SECRET` | шинэ санамсаргүй утга (`openssl rand -base64 32`) | өөр санамсаргүй утга |
| `VERIFY_MN_MODE` | `live` | `live` — зөвхөн 100₮-ийн туршилтын үед, бусад үед `mock` |
| `VERIFY_MN_API_KEY` | `vrf_…` | `vrf_…` (туршилтын үед) |
| `VERIFY_MN_CALLBACK_SECRET` | ≥16 тэмдэгт, санамсаргүй | өөр утга |
| `CRON_SECRET` | ≥16 тэмдэгт, санамсаргүй, callback-ийн нууцаас өөр | өөр утга |
| `EBARIMT_ENABLED` | `true` (борлуулагч батлагдсаны дараа) | `true` (туршилтын үед) |
| `AI_MODE`, `OPENAI_API_KEY` | `live`, `sk-…` | `mock` хангалттай |
| `NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY`, `FINGERPRINT_SECRET_API_KEY`, `NEXT_PUBLIC_FINGERPRINT_REGION` | заавал | хоосон байж болно |
| `NEXT_PUBLIC_IMAGEKIT_*`, `IMAGEKIT_PRIVATE_KEY` | заавал | заавал |
| `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_ALERT_EMAIL` | заавал | заавал (туршилтын имэйл ирэхийн тулд) |
| `SHOW_SAMPLE_CONTENT` | **`false`** | `true` байж болно |

> Production орчинд mock горим, Fingerprint-гүй горим, Resend-гүй горим ажиллахгүй. Апп эдгээрийг шалгаж, тохирохгүй бол тухайн функцийг хаадаг (`src/lib/env.ts`).

---

### Netlify дээр байршуулах бол

- ☐ Production орчныг апп өөрөө таньдаг: Netlify-ийн build-ийн `CONTEXT` (`production` / `deploy-preview` / `branch-deploy`) нь `APP_ENV` болж кодонд суудаг (`next.config.ts`, `src/lib/deploy-env.ts`). Тиймээс Vercel-ийн адил production дээр mock төлбөр, seed хориглогдож, preview-ууд хайлтаас нуугдана. Хүсвэл Netlify UI-д `APP_ENV=production` гэж шууд тохируулж болно.
- ☐ **Cron:** `vercel.json`-ийн cron Netlify дээр ажилладаггүй тул `netlify/functions/reconcile.mts` (scheduled function) 5 минут тутам `/api/cron/reconcile`-ийг `Authorization: Bearer <CRON_SECRET>`-тэй дууддаг. Зөвхөн published production deploy дээр ажиллана. Netlify-д `CRON_SECRET`, `NEXT_PUBLIC_APP_URL` тохируулсан байх ёстой. Deploy хийсний дараа Netlify → Logs → Functions → `reconcile` дээр «Run now» дарж `[cron] reconcile {…}` гарч байгааг шалгана [шалгах: route-ийн ажиллах хугацаа Netlify-ийн function timeout-д багтаж буйг].

## 2. Neon (өгөгдлийн сан ба нэвтрэлт)

- ☐ Branch-ийн бүтэц: **`main`** = production (бодит өгөгдөл); **`dev`** = таны хөгжүүлэлт болон CI-ийн эх (seed-тэй); **`staging`** = 100₮-ийн туршилт (`dev`-ээс үүсгэнэ).
  - Одоогийн `.env` чинь аль branch руу заадгийг Neon Console дээр шалгана. Хэрэв `main` руу заадаг бол `dev` branch шинээр үүсгээд `.env`-ээ түүн рүү шилжүүлнэ. Ингэснээр production-д seed болон e2e-ийн өгөгдөл үлдэхгүй.
- ☐ Production-д migration ажиллуулна (өөрийн компьютер дээрээс):
  ```powershell
  $env:DATABASE_URL_UNPOOLED = "<main branch-ийн unpooled URL>"   # чатад бүү буулга
  npm run db:migrate
  Remove-Item Env:DATABASE_URL_UNPOOLED
  ```
- ☐ **Production-д `db:seed` хэзээ ч ажиллуулахгүй.** Seed доторх захиалга, сэтгэгдэл зохиомол.
  - Скрипт production орчинд (`APP_ENV`/`VERCEL_ENV`/Netlify `CONTEXT`=production) эсвэл `NODE_ENV=production` үед л татгалздаг. Компьютер дээрээ `main`-ийн URL-тай ажиллуулбал ямар ч хамгаалалт байхгүй — болгоомжтой байгаарай. Production-ийн ангилал, барааг админ хэсгээс (`/admin/products/new`) оруулна. Ангиллын хүснэгтийг эхлээд дүүргэх шаардлагатай [шалгах: ангиллыг `dev`-ээс хуулах эсвэл SQL-ээр оруулах].
- ☐ Neon Auth (`main` branch):
  - Configuration → Domains: `https://ДОМЭЙН` нэмнэ. `staging` branch-д `https://staging.ДОМЭЙН` нэмнэ.
  - **Allow Localhost-ийг production branch дээр унтраана.** Neon-ий production checklist-ийн шаардлага.
  - Google OAuth: Google Cloud Console → OAuth client (Web) үүсгэнэ. Authorized redirect URI-г Neon Auth-ийн Google тохиргооны хуудсанд заасан хаягаар оруулна [шалгах]. Client ID/Secret-ийг Neon Auth-д оруулна. OAuth consent screen-ийг «In production» төлөвт оруулна.
  - Имэйл илгээгч: Neon-ий хуваалцсан илгээгч хурдны хязгаартай. Нууц үг сэргээх код олон хэрэглэгчид найдвартай хүрэхийн тулд өөрийн SMTP (Resend SMTP ашиглаж болно) тохируулна [шалгах].
- ☐ Админ эрх: өөрийн имэйлээр сайтад бүртгүүлсний дараа:
  ```powershell
  $env:DATABASE_URL_UNPOOLED = "<main unpooled URL>"; npm run make-admin -- таны@имэйл; Remove-Item Env:DATABASE_URL_UNPOOLED
  ```
  Дараа нь гарч дахин нэвтэрнэ (эрх session-д хадгалагддаг).
- ☐ Neon-ий Point-in-time restore хугацааг төлөвлөгөөндөө шалгана (production өгөгдлийг сэргээх боломж).

---

## 3. Verify.MN (QPay + И-баримт)

Албан ёсны баримт: <https://verify.mn/docs> (callback: `callback.md`, И-баримт: `ebarimt`). Цэсний нэр өөрчлөгдсөн байж болно [шалгах].

- ☐ Verify.MN Console-д **төсөл** үүсгэж, брэндийн нэр, лого, холбоо барих мэдээллийг оруулна. Төлөгчийн банкны апп дээр харагдах нэрийг `src/lib/constants.ts`-ийн `QPAY_RECIPIENT_NAME`-тэй тулгана (одоо «БАТУ МАЙНД»).
- ☐ QPay merchant идэвхжүүлнэ. Орлого орох данс нь **ХХК-ийн нэр дээрх** данс байна (ASSUMPTION A3).
- ☐ Төлөвлөгөө: **1%** (A4). CSV тайлан хураамжийг `ceil(дүн × 1%) + 50₮` гэж тооцдог — гэрээтэйгээ тулгана [шалгах].
- ☐ **Үлдэгдэл цэнэглэнэ** (A5). Үлдэгдэл дуусвал нэхэмжлэх үүсэхгүй (`INSUFFICIENT_BALANCE`). Ийм үед апп `ADMIN_ALERT_EMAIL` руу цагт нэг удаа анхааруулга илгээж, админ самбарт харуулна.
- ☐ API түлхүүр (`vrf_…`) үүсгэж, шаардлагатай эрхүүдийг (QPay нэхэмжлэх, төлөв унших, И-баримт) олгоно. Production болон туршилтад тусдаа түлхүүр хэрэглэх боломжтой бол тусад нь үүсгэнэ.
- ☐ **IP хязгаарлалт:** Vercel тогтмол IP хаяггүй тул IP allowlist идэвхжүүлбэл `IP_NOT_ALLOWED` алдаа гарна. Идэвхжүүлэхгүй, эсвэл Vercel-ийн Static IP / Secure Compute ашиглана [шалгах].
- ☐ Callback-ийн нууц (`VERIFY_MN_CALLBACK_SECRET`) Verify.MN дээрх утгатай яг таарна. Callback хаягийг апп нэхэмжлэх бүрт өөрөө илгээдэг: `NEXT_PUBLIC_APP_URL/api/verify/qpay/callback?order=…`. Зөвхөн https хаягт callback ирнэ.
- ☐ **И-баримтын борлуулагч**: НӨАТ төлөгчийн бүртгэл, И-баримтын системд борлуулагчаар бүртгүүлж, Verify.MN-д холбоно. Батлагдмагц `EBARIMT_ENABLED=true` болгоно.
  - Сугалааны дугаар, QR кодыг апп хадгалдаггүй (Verify.MN-ийн шаардлага); хэрэглэгчид зөвхөн имэйлээр нэг удаа очно.

---

## 4. Resend (имэйл)

- ☐ Resend бүртгэл → Domains → `ДОМЭЙН` (эсвэл `mail.ДОМЭЙН`) нэмж, SPF/DKIM DNS бичлэгүүдийг оруулна. Төлөв **Verified** болтол хүлээнэ.
- ☐ `EMAIL_FROM="Maison <orders@ДОМЭЙН>"` (баталгаажсан домэйн дээр).
- ☐ API key (Sending access) → `RESEND_API_KEY`.
- ☐ `ADMIN_ALERT_EMAIL` — бага үлдэгдэл, төлбөрийн асуудал, Verify.MN-ийн анхааруулга хүлээн авах хаяг.
- ☐ Шалгалт: туршилтын захиалга хийгээд админ → захиалга → **Имэйл** картад «Илгээсэн» гэж харагдана. «Илгээгээгүй» гэж байвал алдааны текст нь шалтгааныг харуулна.
- Тэмдэглэл: `@example.com`, `.test`, `.invalid`, `localhost` хаяг руу хэзээ ч илгээдэггүй. Алдсан имэйлийг cron 5 хүртэл удаа дахин илгээнэ. И-баримтын имэйлийг дахин илгээх боломжгүй.

---

## 5. OpenAI (AI стилист)

- ☐ OpenAI Platform → Billing → **сарын төсвийн хязгаар** тогтооно (F5). Хязгаарт хүрэхэд стилист алдаа өгч, хэрэглэгчийн мессежийн эрхийг буцаана.
- ☐ Энэ төсөлд зориулсан API key → `OPENAI_API_KEY`; `AI_MODE=live`.
- ☐ Загварын нэр `src/lib/ai.ts`-ийн `STYLIST_MODEL`-д (`gpt-6.2-sol`, ASSUMPTION) байгаа. Таны бүртгэлд тухайн загвар идэвхтэй эсэхийг OpenAI-ийн Models хуудсаас шалгана [шалгах].
- ☐ Шалгалт: staging дээр стилистээс асуухад толгой хэсэгт «Жишээ горим» гэсэн бичиг **гарахгүй** байна.

---

## 6. Fingerprint (стилистийн өдрийн хязгаар, робот илрүүлэлт)

- ☐ Fingerprint workspace (бүс: **ap** — Ази) → `NEXT_PUBLIC_FINGERPRINT_REGION=ap`.
- ☐ **Bot Detection-ийг асаана**. Унтраалттай бол бүх хүсэлт 403 болно (апп `bot=not_detected` гэж шаарддаг).
- ☐ Public key → `NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY`, Secret key → `FINGERPRINT_SECRET_API_KEY`. Ruleset ашиглах бол `FINGERPRINT_RULESET_ID`.
- ☐ Allowed origins / request filtering-д `https://ДОМЭЙН`-ийг нэмнэ [шалгах].

---

## 7. ImageKit (зураг)

- ☐ Production-д мөн ImageKit-ийн түлхүүрүүдийг (`NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`, `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`) ашиглана.
- ☐ Барааны бодит зургийг админ хэсгээс upload хийнэ (≤10MB зураг, ≤100MB видео). Одоогийн `public/images/*.webp` нь хичээлийн зураг (багшийн зөвшөөрлөөр) — бодит дэлгүүрт өөрийн барааны зургаар солино.

---

## 8. Контент ба хууль эрх зүй

- ☐ **Хууль, журам:** `/legal/terms`, `/legal/privacy`, `/legal/shipping-returns` хуудсуудыг (`src/lib/legal.ts`) **хуульчаар хянуулна**.
  - `[хаалтан]` доторх бүх утгыг бөглөнө: компанийн нэр, регистр, хаяг, буцаах хугацаа, хадгалах хугацаа, гомдол хүлээн авах байгууллага гэх мэт.
  - Хянуулсны дараа хуудасны дээд талын «Ноорог — хуульчаар хянуулах» баннерыг `src/app/(shop)/legal/[slug]/page.tsx`-ээс устгаж, `LEGAL_UPDATED`-ийн огноог шинэчилнэ.
- ☐ `src/lib/constants.ts`: `STORE_NAME` (брэндийн эцсийн нэр), `SUPPORT_EMAIL`, `SUPPORT_PHONE` — одоо түр утгатай.
- ☐ `src/components/shop/footer.tsx`: `COPYRIGHT_YEAR`.
- ☐ Нүүр хуудасны hero хэсэг (CSS өрөө) — лицензтэй зураг эсвэл видео гарвал солино (E2). Эталон репогийн зураг, видеог **ашиглахгүй** — лицензгүй.
- ☐ `public/og.png` (хуваалцах зураг): брэнд солигдвол `scripts/og-image.html`-ийг засаад `node scripts/gen-og.mjs` ажиллуулна.
- ☐ `SHOW_SAMPLE_CONTENT=false` (E3) — зохиомол сэтгэгдэл, статистик production-д харагдахгүй.
- ☐ Хүргэлтийн үнэ, үнэгүй хүргэлтийн босго (`SHIPPING_OPTIONS`, `FREE_SHIPPING_THRESHOLD_MNT`) бодит нөхцөлтэй таарч байгаа эсэх.

---

## 9. GitHub Actions (CI)

`.github/workflows/ci.yml` ажиллах дараалал:
- **check** — lint, typecheck, unit тест. Нууц шаардахгүй.
- **e2e** — Neon дээр түр branch үүсгэнэ (`dev`-ийн хуулбар, Neon Auth хэрэглэгчидтэйгээ хамт) → migrate → build → Playwright → branch-ийг устгана. Төлбөр, AI, имэйл mock горимоор ажиллах тул юу ч бодитоор төлөгдөхгүй, илгээгдэхгүй.

Тохируулах алхмууд:

1. ☐ Git суулгана (`winget install Git.Git`) → GitHub дээр **private** repo үүсгэнэ → кодоо push хийнэ. `.env*` файлууд `.gitignore`-оор хаагдсан тул repo-д орохгүй. Push хийхийн өмнө `git status` ажиллуулж шалгана.
2. ☐ Repo → Settings → Secrets and variables → Actions:
   - **Variables:** `NEON_PROJECT_ID`, `NEON_PARENT_BRANCH` (= `dev`), `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`, `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY`
   - **Secrets:** `NEON_API_KEY` (Neon → Account/Organization settings → API keys), `IMAGEKIT_PRIVATE_KEY`
   - Cookie, callback, cron-ийн нууцуудыг workflow ажиллах бүрт санамсаргүйгээр шинээр үүсгэдэг тул оруулах шаардлагагүй.
3. ☐ `main` branch-д branch protection тохируулж, **check** болон **e2e** ногоон болохыг шаардана.
4. ☐ Түр branch-ууд 1 хоногийн дараа автоматаар устах (`expires_at`) бөгөөд ажил дуусахад шууд устгагддаг. Neon Console-д `ci-…` нэртэй branch удаан үлдвэл гараар устгана.

---

## 10. Бодит 100₮-ийн туршилт (та өөрөө хийнэ)

Зорилго: бодит QPay → callback → paid → имэйл → И-баримт гинжин урсгал бүхэлдээ ажиллаж байгааг баталгаажуулах.

**Бэлтгэл**
- ☐ `staging` branch-ийг deploy хийнэ. Preview env-д: `VERIFY_MN_MODE=live`, жинхэнэ `vrf_` түлхүүр, `EBARIMT_ENABLED=true`, Resend түлхүүр, `NEXT_PUBLIC_APP_URL=https://staging.ДОМЭЙН`.
- ☐ **Deployment Protection:** Vercel-ийн preview хамгаалалт Verify.MN-ийн callback-ийг 401-ээр хаадаг. Туршилтын хугацаанд Project → Settings → Deployment Protection-ийг түр унтрааж, дууссаны дараа буцааж асаана [шалгах].
- ☐ Admin самбараас 100₮-ийн туршилтын бараа үүсгэнэ (staging DB дээр, нөөц 1).
  - Стандарт хүргэлт 7,000₮ нэмэгдэх тул нийт **7,100₮** төлнө. 7-р алхамд бүхэлд нь буцаана.
  - Яг 100₮-өөр шалгах бол staging дээр `SHIPPING_OPTIONS.standard.priceMnt`-ийг түр 0 болгож deploy хийгээд, туршилтын дараа буцаана. QPay-ийн доод хэмжээ 100₮.

**Туршилт**
1. ☐ Өөрийн бодит имэйлээр бүртгүүлж, туршилтын барааг худалдаж авна → QPay QR → банкны аппаар төлнө.
2. ☐ 3–5 секундийн дотор «Баярлалаа!» хуудас нээгдэнэ.
3. ☐ Админ → захиалга: төлөв **Төлсөн**, түүхэнд нэг `paid` мөр байна.
4. ☐ Vercel → Logs: `/api/verify/qpay/callback` хүсэлт **200** хариутай (401 эсвэл 503 биш).
5. ☐ Имэйл: «захиалга баталгаажлаа» ирсэн. И-баримт идэвхтэй бол «И-баримт» имэйл ирж, сугалааны дугаар, ДДТД-тэй байна. Админы Имэйл карт дээр хоёулаа «Илгээсэн» төлөвтэй.
6. ☐ ebarimt.mn дээр ДДТД-ээр баримт харагдана.
7. ☐ Админ → **Буцаалт бүртгэх** (төлсөн бүх дүн, банкны лавлахтай) → буцаалтын имэйл ирнэ. И-баримт цуцлагдсан эсэхийг шалгана. Мөнгийг банкаар өөрөө буцааж шилжүүлнэ.
8. ☐ Cron: Vercel → Cron Jobs → `reconcile`-ийг гараар ажиллуулахад 200 хариу өгнө.
9. ☐ Дууссаны дараа: Deployment Protection-ийг асаана; staging-ийг `VERIFY_MN_MODE=mock` болгоно.

**Тайлан** (бөглөөд хадгална):

| # | Шалгалт | Хүлээгдэж буй | Бодит үр дүн | Цаг |
|---|---|---|---|---|
| 1 | Нэхэмжлэх үүссэн | QR харагдана | | |
| 2 | Төлбөр → success хуудас | ≤5 сек | | |
| 3 | Захиалгын төлөв | Төлсөн, нэг `paid` | | |
| 4 | Callback | 200 | | |
| 5 | Баталгаажуулах имэйл | Илгээсэн | | |
| 6 | И-баримт имэйл + ebarimt.mn | ДДТД таарна | | |
| 7 | Буцаалт + имэйл + баримт цуцлалт | бүгд | | |
| 8 | Cron | 200 | | |

Аль нэг алхам амжилтгүй болбол **нээлтийг хойшлуулна**. Vercel-ийн лог болон админы «Төлбөрийн асуудал» хэсгийг шалгана.

---

## 11. Нээлтийн өдөр

- ☐ Production env-ийг татаж аваад шалгана (Vercel CLI шаардлагатай: `npm i -g vercel`, дараа нь `vercel login`, `vercel link`):
  ```powershell
  vercel env pull .env.production.local --environment=production
  npm run check:launch
  Remove-Item .env.production.local      # нууц агуулсан тул устгана
  ```
  Үр дүн **0 алдаа** байх ёстой; анхааруулга (`!`) тус бүрийг ухамсартайгаар шийдвэрлэнэ. Скрипт зөвхөн хувьсагчийн нэрийг хэвлэнэ.
- ☐ GitHub дээр **check** болон **e2e** ногоон байна.
- ☐ `main` → Vercel Production deploy → `https://ДОМЭЙН` дээр: бүртгүүлэх, Google-ээр нэвтрэх, сагс, төлбөр төлөх хуудас хүртэл явж үзнэ.
- ☐ `https://ДОМЭЙН/robots.txt`, `/sitemap.xml` нээгдэнэ; Google Search Console-д sitemap-ийг бүртгүүлнэ.
- ☐ Verify.MN-ийн үлдэгдэл хангалттай; `ADMIN_ALERT_EMAIL` ажиллаж байгаа.

## 12. Нээлтийн дараа

- **Өдөр бүр:** админ самбарын «Төлбөрийн асуудал», «Нөөц багассан» хэсэг; `ADMIN_ALERT_EMAIL`.
- **Буцаах (rollback):** Vercel → Deployments → өмнөх ажиллаж байсан deploy → *Promote to Production*. Өгөгдлийн сангийн migration буцаах шаардлагатай бол Neon-ий point-in-time restore-оор шинэ branch үүсгэж шалгасны дараа шилжүүлнэ.
- **Callback-ийн нууцыг солих (тасалдалгүй):**
  1. Хуучин утгыг `VERIFY_MN_CALLBACK_SECRET_PREVIOUS`-д хуулна.
  2. Шинэ утгыг `VERIFY_MN_CALLBACK_SECRET`-д оруулж redeploy хийнэ.
  3. Verify.MN дээр шинэ утгыг тохируулна.
  4. Нэг өдрийн дараа `…_PREVIOUS`-ийг устгана.
- **Бусад түлхүүр алдагдсан бол:** тухайн үйлчилгээ дээр шинэ түлхүүр үүсгэж Vercel-д солих → redeploy → хуучныг хүчингүй болгоно.
- **Neon Auth:** `NEON_AUTH_COOKIE_SECRET`-ийг солиход бүх хэрэглэгч системээс гарна.
