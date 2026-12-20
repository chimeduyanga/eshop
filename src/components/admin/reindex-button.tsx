"use client";

import { SparklesIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// MOCK (ASSUMPTION E1, like the reference repo): search is Postgres full-text + trigram, there are no embeddings
// to rebuild yet. The button stays so the admin flow matches the reference design.
export function ReindexButton() {
  return (
    <Button
      variant="outline"
      onClick={() => toast("AI хайлт холбогдоогүй байна", { description: "Хайлт одоогоор Postgres full-text-ээр ажилладаг тул дахин индекслэх зүйл алга." })}
    >
      <SparklesIcon /> Embeddings шинэчлэх
    </Button>
  );
}
