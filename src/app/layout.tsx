import type { Metadata } from "next";
import { Geist, Geist_Mono, Literata } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { OG_IMAGE, STORE_NAME } from "@/lib/constants";
import "./globals.css";

// Mongolian Cyrillic (Ө U+04E8, Ү U+04AE) lives in cyrillic-ext, so both Cyrillic subsets are loaded.
// Literata replaces the repo's Newsreader headings, which has no Cyrillic (ASSUMPTION D2).
// next/font options must be literals, so the subset list is repeated per font.
const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const serif = Literata({
  variable: "--font-serif",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: { default: STORE_NAME, template: `%s · ${STORE_NAME}` },
  description: "Өдөр тутмын амьдралд зориулан нямбай сонгосон эд зүйлс.",
  openGraph: { type: "website", locale: "mn_MN", siteName: STORE_NAME, images: [OG_IMAGE] },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="mn" className={`${sans.variable} ${mono.variable} ${serif.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
