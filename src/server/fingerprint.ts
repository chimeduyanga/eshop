import "server-only";
import { FingerprintServerApiClient, Region, type Event } from "@fingerprint/node-sdk";
import { aiEnv } from "@/lib/env";

// The visitor id that AI credits are counted against. It comes from Fingerprint's Server API, looked up by the
// event id the browser sends — never from the client — so it can't be spoofed. Bots, replayed payloads, blocked
// events and stale identifications get no id (fail closed).

export type VisitorCheck = { ok: true; visitorId: string } | { ok: false; reason: string };

const MAX_AGE_MS = 5 * 60 * 1000;
/** Browser-made id accepted only in mock mode (dev/preview without Fingerprint keys). */
const MOCK_EVENT = /^mock_[a-z0-9-]{16,64}$/;

/** Pure decision on a Fingerprint event (unit-tested). */
export function visitorFromEvent(event: Event | null | undefined, now = Date.now()): VisitorCheck {
  if (!event) return { ok: false, reason: "not_found" };
  if (event.source !== "device") return { ok: false, reason: "not_device" };
  if (event.replayed) return { ok: false, reason: "replayed" };
  if (event.rule_action?.type === "block") return { ok: false, reason: "blocked_by_rule" };
  if (typeof event.timestamp === "number" && now - event.timestamp > MAX_AGE_MS) return { ok: false, reason: "stale" };
  // Bot Detection must be enabled for the workspace; without a verdict we don't trust the event.
  if (event.bot !== "not_detected") return { ok: false, reason: event.bot ? `bot:${event.bot}` : "no_bot_result" };
  const id = event.identification?.visitor_id;
  return id ? { ok: true, visitorId: id } : { ok: false, reason: "no_visitor_id" };
}

let client: FingerprintServerApiClient | null = null;
const REGIONS = { us: Region.Global, eu: Region.EU, ap: Region.AP } as const;

export async function verifyVisitor(eventId: string | null | undefined): Promise<VisitorCheck> {
  if (!eventId || eventId.length > 100) return { ok: false, reason: "missing_event_id" };
  const env = aiEnv();
  if (!env.FINGERPRINT_SECRET_API_KEY) {
    // Mock: no Fingerprint keys outside production (aiEnv refuses production without them).
    return MOCK_EVENT.test(eventId) ? { ok: true, visitorId: eventId } : { ok: false, reason: "invalid_mock_event" };
  }
  client ??= new FingerprintServerApiClient({ apiKey: env.FINGERPRINT_SECRET_API_KEY, region: REGIONS[env.NEXT_PUBLIC_FINGERPRINT_REGION] });
  try {
    const event = await client.getEvent(eventId, env.FINGERPRINT_RULESET_ID ? { ruleset_id: env.FINGERPRINT_RULESET_ID } : undefined);
    const check = visitorFromEvent(event);
    if (!check.ok) console.warn("[fingerprint] rejected:", check.reason); // reason only, never ids
    return check;
  } catch (err) {
    console.error("[fingerprint] lookup failed:", err instanceof Error ? err.message : err);
    return { ok: false, reason: "lookup_failed" };
  }
}
