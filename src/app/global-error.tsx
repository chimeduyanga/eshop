"use client";

import { ErrorState } from "@/components/error-state";
import "./globals.css";

// Replaces the root layout when it fails, so it brings its own <html>/<body> (no metadata export: use <title>).
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="mn" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <title>Алдаа гарлаа · Maison</title>
        <ErrorState error={error} retry={retry} />
      </body>
    </html>
  );
}
