import { Body, Container, Head, Hr, Html, Link, Preview, Section, Text } from "@react-email/components";
import { STORE_NAME, STORE_TAGLINE, SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/constants";

// One layout for every email (phase 9). Inline styles only: email clients ignore stylesheets and web fonts,
// so the serif is a system fallback. No images: placeholder SVGs don't render in most mail apps.

export const C = { ink: "#2a211b", muted: "#75695f", line: "#e7ddd2", paper: "#faf7f2", card: "#ffffff", caramel: "#a86a3d" };
export const s = {
  h1: { fontFamily: "Georgia, 'Times New Roman', serif", fontSize: "26px", lineHeight: "32px", fontWeight: 500, color: C.ink, margin: "0 0 12px" },
  h2: { fontFamily: "Georgia, 'Times New Roman', serif", fontSize: "18px", lineHeight: "24px", fontWeight: 500, color: C.ink, margin: "24px 0 8px" },
  p: { fontSize: "15px", lineHeight: "24px", color: C.ink, margin: "0 0 12px" },
  small: { fontSize: "13px", lineHeight: "20px", color: C.muted, margin: "0 0 6px" },
  box: { backgroundColor: C.paper, borderRadius: "12px", padding: "16px 20px", margin: "16px 0" },
  button: { display: "inline-block", backgroundColor: C.ink, color: "#ffffff", borderRadius: "999px", padding: "12px 22px", fontSize: "14px", fontWeight: 600, textDecoration: "none" },
} as const;

export function EmailLayout({ preview, appUrl, children }: { preview: string; appUrl: string; children: React.ReactNode }) {
  return (
    <Html lang="mn">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: C.paper, margin: 0, padding: "24px 0", fontFamily: "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" }}>
        <Container style={{ maxWidth: "560px", margin: "0 auto", backgroundColor: C.card, borderRadius: "16px", border: `1px solid ${C.line}`, padding: "32px 28px" }}>
          <Link href={appUrl} style={{ fontFamily: "Georgia, serif", fontSize: "22px", color: C.ink, textDecoration: "none" }}>
            {STORE_NAME}
          </Link>
          <Section style={{ marginTop: "24px" }}>{children}</Section>
          <Hr style={{ borderColor: C.line, margin: "28px 0 16px" }} />
          <Text style={s.small}>
            Асуулт байвал <Link href={`mailto:${SUPPORT_EMAIL}`} style={{ color: C.caramel }}>{SUPPORT_EMAIL}</Link> хаягаар эсвэл {SUPPORT_PHONE} дугаараар холбогдоорой.
          </Text>
          <Text style={s.small}>
            {STORE_NAME} — {STORE_TAGLINE}. Энэ имэйлийг таны захиалгын дагуу илгээв.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
