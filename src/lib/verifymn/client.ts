// Live Verify.MN client: fetch + AbortSignal.timeout, typed errors, retries with the same Idempotency-Key and body.
// The API key is passed in by the server-only factory (src/server/verify.ts); it never reaches the browser or logs.
import { VERIFY_ERROR_CODES, VerifyError, type VerifyErrorCode } from "./errors";
import type { CreateInvoiceBody, CreatedInvoice, CreatedReceipt, CreateReceiptBody, InvoiceStatus, VerifyClient } from "./types";

export const VERIFY_BASE_URL = "https://api.verify.mn";

type Options = {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  /** Backoff before retry n (1-based). Tests pass () => 0. */
  backoffMs?: (attempt: number) => number;
  maxAttempts?: number;
};

const DEFAULT_TIMEOUT_MS = 10_000;

export function createLiveClient(opts: Options): VerifyClient {
  const base = opts.baseUrl ?? VERIFY_BASE_URL;
  const doFetch = opts.fetch ?? fetch;
  const backoff = opts.backoffMs ?? ((n) => 300 * 2 ** (n - 1));
  const maxAttempts = opts.maxAttempts ?? 3;

  async function call<T>(method: "GET" | "POST" | "DELETE", path: string, init: { body?: unknown; idempotencyKey?: string; timeoutMs?: number }): Promise<T> {
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          Accept: "application/json",
          ...(init.body !== undefined && { "Content-Type": "application/json" }),
          ...(init.idempotencyKey && { "Idempotency-Key": init.idempotencyKey }),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(init.timeoutMs ?? DEFAULT_TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (e) {
      const name = (e as Error)?.name;
      throw new VerifyError(name === "TimeoutError" || name === "AbortError" ? "TIMEOUT" : "NETWORK", `Verify.MN ${method} ${path}: ${name ?? "error"}`);
    }
    const data = (await res.json().catch(() => null)) as ({ code?: string; message?: string } & Record<string, unknown>) | null;
    if (res.ok) return data as T;
    const code = VERIFY_ERROR_CODES.includes(data?.code as VerifyErrorCode)
      ? (data!.code as VerifyErrorCode)
      : res.status === 429
        ? "RATE_LIMITED"
        : res.status >= 500
          ? "SERVER_ERROR"
          : "VALIDATION_FAILED";
    // The message is Verify.MN's Mongolian text: fine for the admin log, never shown to customers.
    throw new VerifyError(code, `Verify.MN ${method} ${path}: ${res.status} ${code}`, res.status, data ?? undefined);
  }

  return withCreateRetry(
    {
      mode: "live",
      createInvoice: (idempotencyKey: string, body: CreateInvoiceBody, o?: { timeoutMs?: number }) =>
        call<CreatedInvoice>("POST", "/qpay/invoices", { body, idempotencyKey, timeoutMs: o?.timeoutMs }),
      // Status reads are not retried: callers (poll, callback, cron) come back on their own schedule.
      getInvoice: (invoiceId: string, o?: { timeoutMs?: number }) =>
        call<InvoiceStatus>("GET", `/qpay/invoices/${encodeURIComponent(invoiceId)}`, { timeoutMs: o?.timeoutMs }),
      // Receipts are not retried here: RESULT_UNKNOWN wants "a few minutes later", which the cron does.
      createReceipt: (idempotencyKey: string, body: CreateReceiptBody, o?: { timeoutMs?: number }) =>
        call<CreatedReceipt>("POST", "/ebarimt/receipts", { body, idempotencyKey, timeoutMs: o?.timeoutMs }),
      cancelReceipt: (ddtd: string, o?: { timeoutMs?: number }) =>
        call<{ ddtd: string; status: "RETURNED" }>("DELETE", `/ebarimt/receipts/${encodeURIComponent(ddtd)}`, { timeoutMs: o?.timeoutMs }),
    },
    { backoffMs: backoff, maxAttempts },
  );
}

/**
 * Invoice creation policy (Plan §1.5): timeout / 5xx / IDEMPOTENCY_IN_PROGRESS → exponential backoff, ≤ 3 attempts,
 * always the same Idempotency-Key and body, so Verify.MN creates at most one invoice.
 */
export function withCreateRetry(client: VerifyClient, opts: { backoffMs?: (n: number) => number; maxAttempts?: number } = {}): VerifyClient {
  const backoff = opts.backoffMs ?? ((n) => 300 * 2 ** (n - 1));
  const max = opts.maxAttempts ?? 3;
  return {
    mode: client.mode,
    getInvoice: client.getInvoice.bind(client),
    createReceipt: client.createReceipt.bind(client),
    cancelReceipt: client.cancelReceipt.bind(client),
    async createInvoice(key, body, o) {
      for (let attempt = 1; ; attempt++) {
        try {
          return await client.createInvoice(key, body, o);
        } catch (e) {
          if (!(e instanceof VerifyError) || !e.retryable || attempt >= max) throw e;
          await new Promise((r) => setTimeout(r, backoff(attempt)));
        }
      }
    },
  };
}
