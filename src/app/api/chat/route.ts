import OpenAI from "openai";
import { z } from "zod";
import { db } from "@/db";
import { FREE_CHAT_MESSAGES, MAX_HISTORY, MAX_MESSAGE_CHARS, MAX_TOOL_ROUNDS, STYLIST_MODEL, type ChatEvent } from "@/lib/ai";
import { getUser } from "@/lib/auth/server";
import { aiEnv } from "@/lib/env";
import { creditsLeft, refundCredit, takeCredit } from "@/server/ai-credits";
import { verifyVisitor } from "@/server/fingerprint";
import { rateLimit } from "@/server/ratelimit";
import { buildInstructions, buildTools, mockStylist, toolEvent } from "@/server/stylist-core";
import { getStylistCatalog, getStylistOrders } from "@/server/stylist";

// AI stylist. Each message costs one of FREE_CHAT_MESSAGES daily credits of the Fingerprint visitor; the credit is
// taken atomically BEFORE the model is called (parallel requests can't overspend) and given back if the model fails
// to start. Response: NDJSON ChatEvent lines; the credits left are in the `x-credits-left` header.

export const maxDuration = 60;
const FEATURE = "chat";
const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status: number, extra: Record<string, string> = {}) => Response.json({ error }, { status, headers: { ...noStore, ...extra } });

function config() {
  try {
    return aiEnv();
  } catch (err) {
    console.error("[chat]", err instanceof Error ? err.message : err); // names of the bad variables only
    return null;
  }
}
const UNAVAILABLE = "Стилист одоогоор ажиллахгүй байна. Түр хүлээгээд дахин оролдоно уу.";
const UNVERIFIED = "Таны хөтчийг баталгаажуулж чадсангүй. Зар хаагч (ad blocker) ашиглаж байвал энэ сайтад зөвшөөрөөд дахин оролдоно уу.";

export async function GET(request: Request) {
  const env = config();
  if (!env) return fail(UNAVAILABLE, 503);
  const visitor = await verifyVisitor(new URL(request.url).searchParams.get("eventId"));
  if (!visitor.ok) return fail(UNVERIFIED, 403);
  return Response.json({ credits: await creditsLeft(db, visitor.visitorId, FEATURE, FREE_CHAT_MESSAGES), mode: env.AI_MODE }, { headers: noStore });
}

const Body = z.object({
  eventId: z.string().min(1).max(100),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(4000) }))
    .min(1)
    .max(40)
    .refine((ms) => ms.at(-1)?.role === "user" && ms.at(-1)!.content.length <= MAX_MESSAGE_CHARS),
});

export async function POST(request: Request) {
  const env = config();
  if (!env) return fail(UNAVAILABLE, 503);
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("Мессежийг илгээж чадсангүй.", 400);

  const visitor = await verifyVisitor(body.data.eventId);
  if (!visitor.ok) return fail(UNVERIFIED, 403);
  const visitorId = visitor.visitorId;

  // A second guard for live mode: per-IP hourly cap (a visitor id can be rotated only with real effort).
  if (env.AI_MODE === "live") {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
    if (!(await rateLimit(db, `chat-ip:${ip}`, 30, 3600))) return fail("Хэт олон хүсэлт ирлээ. Түр хүлээнэ үү.", 429);
  }

  const left = await takeCredit(db, visitorId, FEATURE, FREE_CHAT_MESSAGES);
  if (left === null) {
    return fail(`Өнөөдрийн ${FREE_CHAT_MESSAGES} үнэгүй асуултаа ашигласан байна. Маргааш дахин ирээрэй!`, 402, { "x-credits-left": "0" });
  }

  const messages = body.data.messages.slice(-MAX_HISTORY);
  let events: AsyncGenerator<ChatEvent>;
  try {
    const user = await getUser();
    const [catalog, orders] = await Promise.all([getStylistCatalog(), user ? getStylistOrders(user.id) : Promise.resolve([])]);

    if (env.AI_MODE === "mock") {
      events = mockEvents(mockStylist(messages, catalog, orders, !!user));
    } else {
      const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY, timeout: 30_000, maxRetries: 1 });
      const firstName = user ? (user.name?.trim().split(/\s+/).at(-1) ?? "") : null;
      const base = {
        model: STYLIST_MODEL,
        instructions: buildInstructions(catalog, orders, firstName),
        tools: buildTools(catalog, orders),
        reasoning: { effort: "low" as const },
        max_output_tokens: 2000,
        store: true, // previous_response_id needs the stored response for tool follow-ups
        stream: true as const,
      };
      const first = await openai.responses.create({ ...base, input: messages });
      events = liveEvents(openai, base, first, catalog, orders);
    }
  } catch (err) {
    console.error("[chat] model call failed:", err instanceof Error ? err.message : err);
    await refundCredit(db, visitorId, FEATURE); // an outage or a bad key shouldn't burn a credit
    return fail(UNAVAILABLE, 502, { "x-credits-left": String(left + 1) });
  }

  const encoder = new TextEncoder();
  // Pull-based: nothing is produced after the client disconnects; cancel() stops the model stream.
  const stream = new ReadableStream({
    async pull(controller) {
      const { value, done } = await events.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
    },
    async cancel() {
      await events.return(undefined);
    },
  });
  return new Response(stream, { headers: { ...noStore, "Content-Type": "application/x-ndjson; charset=utf-8", "x-credits-left": String(left) } });
}

/** Mock replies are streamed in small pieces so the UI behaves as with a real model. */
async function* mockEvents(list: ChatEvent[]): AsyncGenerator<ChatEvent> {
  for (const e of list) {
    if (e.type !== "text") {
      yield e;
      continue;
    }
    const parts = e.delta.match(/\S+\s*/g) ?? [e.delta];
    for (let i = 0; i < parts.length; i += 3) {
      await new Promise((r) => setTimeout(r, 25));
      yield { type: "text", delta: parts.slice(i, i + 3).join("") };
    }
  }
}

type Stream = AsyncIterable<OpenAI.Responses.ResponseStreamEvent>;

async function* liveEvents(
  openai: OpenAI,
  base: Omit<OpenAI.Responses.ResponseCreateParamsStreaming, "input">,
  first: Stream,
  catalog: Parameters<typeof toolEvent>[2],
  orders: Parameters<typeof toolEvent>[3],
): AsyncGenerator<ChatEvent> {
  let stream = first;
  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      let responseId = "";
      const outputs: OpenAI.Responses.ResponseInputItem[] = [];
      for await (const e of stream) {
        if (e.type === "response.created") responseId = e.response.id;
        else if (e.type === "response.output_text.delta") yield { type: "text", delta: e.delta };
        else if (e.type === "response.output_item.done" && e.item.type === "function_call") {
          const shown = toolEvent(e.item.name, e.item.arguments, catalog, orders);
          if (shown) yield shown;
          outputs.push({ type: "function_call_output", call_id: e.item.call_id, output: shown ? "Shown to the shopper. Now reply in text." : "Nothing to show." });
        } else if (e.type === "response.failed" || e.type === "error") {
          console.error("[chat] stream error:", e.type);
        }
      }
      if (!outputs.length || !responseId) return;
      stream = await openai.responses.create({ ...base, stream: true, previous_response_id: responseId, input: outputs });
    }
  } catch (err) {
    console.error("[chat]", err instanceof Error ? err.message : err); // the client keeps partial text or shows a fallback
  }
}
