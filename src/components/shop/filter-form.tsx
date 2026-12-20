"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * A plain GET form (works without JavaScript) that, with JavaScript, navigates client-side, drops empty fields,
 * and re-submits as soon as a checkbox, radio or select changes. Text/number fields submit on Enter or the button.
 */
export function FilterForm({ action, className, children }: { action: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function navigate(form: HTMLFormElement) {
    const sp = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v.trim() !== "") sp.append(k, v.trim());
    const qs = sp.toString();
    startTransition(() => router.push(qs ? `${action}?${qs}` : action, { scroll: false }));
  }

  return (
    <form
      action={action}
      method="get"
      data-pending={pending || undefined}
      className={cn("transition-opacity data-pending:opacity-60", className)}
      onSubmit={(e) => {
        e.preventDefault();
        navigate(e.currentTarget);
      }}
      onChange={(e) => {
        const t = e.target as unknown as HTMLInputElement | HTMLSelectElement;
        if (!t.name) return; // UI-only controls (e.g. the mobile filter toggle) are not filters
        if (t.type === "checkbox" || t.type === "radio" || t.tagName === "SELECT") navigate(e.currentTarget);
      }}
    >
      {children}
    </form>
  );
}
