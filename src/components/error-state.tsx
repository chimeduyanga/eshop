"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCwIcon } from "lucide-react";
import { LogoMark } from "@/components/shop/logo";
import { SUPPORT_EMAIL } from "@/lib/constants";

/** Shared body of the error boundaries (T5). Production hides server error messages; only the digest is shown, to quote to support. */
export function ErrorState({ error, retry, home = "/", homeLabel = "Нүүр хуудас" }: { error: unknown; retry: () => void; home?: string; homeLabel?: string }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <main role="alert" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-4 py-24 text-center">
      <LogoMark className="size-16 text-caramel" />
      <h1 className="font-heading text-3xl font-medium tracking-tight md:text-4xl">Уучлаарай, алдаа гарлаа</h1>
      <p className="text-muted-foreground">
        Хуудсыг ачаалах үед түр зуурын саатал гарлаа. Дахин оролдоно уу. Асуудал үргэлжилбэл{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-foreground underline underline-offset-4">
          {SUPPORT_EMAIL}
        </a>{" "}
        хаягаар бидэнд мэдэгдээрэй.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <RotateCwIcon className="size-4" />
          Дахин оролдох
        </button>
        <Link href={home} className="inline-flex h-11 items-center rounded-full border px-6 text-sm font-medium hover:bg-muted">
          {homeLabel}
        </Link>
      </div>
      {digest && <p className="font-mono text-xs text-muted-foreground">Алдааны код: {digest}</p>}
    </main>
  );
}
