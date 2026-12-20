// Shared (client + server) pieces of the AI stylist (phase 8).

/**
 * OpenAI model for the stylist. Checked against developers.openai.com/api/docs/models on 2026-12-19:
 * GPT-6.2 Sol is the "balance of intelligence and cost" model, supports the Responses API, function calling and
 * reasoning.effort "low". ASSUMPTION: chosen over GPT-6 Luna (cheaper) for better Mongolian; change it here only.
 */
export const STYLIST_MODEL = "gpt-6.2-sol";
/** Free stylist messages per Fingerprint visitor per Ulaanbaatar day. */
export const FREE_CHAT_MESSAGES = 3;
/** Model calls per message: the first answer plus at most two follow-ups after tool calls. */
export const MAX_TOOL_ROUNDS = 3;
export const MAX_MESSAGE_CHARS = 1000;
export const MAX_HISTORY = 12;

/** Product card shown in the chat. `quickAddVariantId` is set when the product has a single in-stock variant. */
export type ChatProduct = {
  id: number;
  slug: string;
  name: string;
  categoryName: string;
  image: string | null;
  priceMnt: number;
  ratingAvg: number;
  ratingCount: number;
  stock: number;
  quickAddVariantId: number | null;
};

export type ChatOrder = {
  id: number;
  number: string;
  status: string;
  statusLabel: string;
  carrier: string | null;
  trackingNumber: string | null;
  totalMnt: number;
};

/** One line of the NDJSON stream from POST /api/chat. */
export type ChatEvent =
  | { type: "text"; delta: string }
  | { type: "products"; products: ChatProduct[] }
  | { type: "order"; order: ChatOrder }
  | { type: "error"; message: string };

export type ChatMessage = { role: "user" | "assistant"; content: string };

export const CHAT_SUGGESTIONS = [
  "350,000₮-өөс доош бэлэг",
  "Уншлагын буланд гэрэл",
  "Аль сүлжмэл нь илүү дулаан бэ?",
  "Миний захиалга хаана явна?",
];

/** Splits an NDJSON buffer into complete lines; the unfinished tail is returned for the next chunk. */
export function splitNdjson(buffer: string): { lines: string[]; rest: string } {
  const parts = buffer.split("\n");
  const rest = parts.pop() ?? "";
  return { lines: parts.filter((l) => l.trim() !== ""), rest };
}
