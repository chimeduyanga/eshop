// Brand — a single place to rename the store (placeholder until launch, see ASSUMPTION E2).
export const STORE_NAME = "Maison";
export const STORE_TAGLINE = "Өдөр тутмын амьдралд зориулсан эд зүйлс";
/** Customer help address and phone — PLACEHOLDERS until launch (ASSUMPTION E2; replace in the LAUNCH checklist). */
export const SUPPORT_EMAIL = "tuslamj@maison.mn";
export const SUPPORT_PHONE = "7700-0000";
/** Default share image (public/og.png, from scripts/og-image.html). Social sites can't show SVG, so it also stands in for SVG product images. */
export const OG_IMAGE = { url: "/og.png", width: 1200, height: 630, alt: `${STORE_NAME} — ${STORE_TAGLINE}` };

// Commerce rules (ASSUMPTIONS D4–D5). Amounts are whole tögrög (MNT).
export const FREE_SHIPPING_THRESHOLD_MNT = 300_000;
export const GIFTS_UNDER_MNT = 350_000; // reference repo: "Gifts under $100" (approved 2026-12-18)
export const SHIPPING_OPTIONS = {
  standard: { label: "Стандарт хүргэлт (2–3 хоног)", priceMnt: 7_000 },
  express: { label: "Шуурхай хүргэлт (тухайн өдөртөө)", priceMnt: 15_000 },
} as const;

// Payment rules (PDF §3, §11.3; ASSUMPTION C1).
export const ORDER_HOLD_MINUTES = 30;
export const QPAY_MIN_AMOUNT_MNT = 100;
export const QPAY_MAX_AMOUNT_MNT = 100_000_000;
/** Shown on the pay page: payers see this recipient name in their bank app. */
export const QPAY_RECIPIENT_NAME = "БАТУ МАЙНД";

export const TIME_ZONE = "Asia/Ulaanbaatar";
