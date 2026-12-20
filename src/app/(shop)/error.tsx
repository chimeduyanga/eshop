"use client";

import { ErrorState } from "@/components/error-state";

// Inside the shop layout, so the header, footer and cart stay usable.
export default function ShopError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorState error={error} retry={retry} />;
}
