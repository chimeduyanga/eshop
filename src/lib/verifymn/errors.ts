// Typed Verify.MN errors. Branch on `code` (the API's machine-readable field), never on the Mongolian message.

export const VERIFY_ERROR_CODES = [
  "VALIDATION_FAILED",
  "UNAUTHORIZED",
  "INSUFFICIENT_BALANCE",
  "SCOPE_NOT_ALLOWED",
  "IP_NOT_ALLOWED",
  "NOT_FOUND",
  "SETTINGS_INCOMPLETE",
  "IDEMPOTENCY_IN_PROGRESS",
  "IDEMPOTENCY_CONFLICT",
  "THIRD_PARTY",
  "RESULT_UNKNOWN",
  "RATE_LIMITED",
  "ALREADY_RETURNED",
  "ACCOUNT_FROZEN",
  "SERVICE_DISABLED",
  // Ours: the request never got a usable answer.
  "TIMEOUT",
  "NETWORK",
  "SERVER_ERROR",
] as const;
export type VerifyErrorCode = (typeof VERIFY_ERROR_CODES)[number];

export class VerifyError extends Error {
  constructor(
    readonly code: VerifyErrorCode,
    message: string,
    readonly httpStatus?: number,
    /** The error body's other fields, e.g. `ddtd` on an eBarimt IDEMPOTENCY_CONFLICT after 24 h. */
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "VerifyError";
  }

  /** Worth repeating with the same Idempotency-Key and body. */
  get retryable() {
    return ["TIMEOUT", "NETWORK", "SERVER_ERROR", "IDEMPOTENCY_IN_PROGRESS", "RATE_LIMITED", "THIRD_PARTY"].includes(this.code);
  }

  /** The owner must act in the Verify.MN console (top up, finish settings): alert the admin, don't retry. */
  get needsOwner() {
    return ["INSUFFICIENT_BALANCE", "SETTINGS_INCOMPLETE", "UNAUTHORIZED", "SCOPE_NOT_ALLOWED", "IP_NOT_ALLOWED", "ACCOUNT_FROZEN", "SERVICE_DISABLED"].includes(
      this.code,
    );
  }
}

export const isVerifyError = (e: unknown): e is VerifyError => e instanceof VerifyError;

/** Customer-facing message (no internals). */
export function customerMessage(e: unknown) {
  if (isVerifyError(e) && e.needsOwner) return "Төлбөрийн систем түр ажиллахгүй байна. Бид асуудлыг шийдэж байна — дараа дахин оролдоно уу.";
  return "QPay нэхэмжлэх үүсгэж чадсангүй. Түр хүлээгээд дахин оролдоно уу.";
}
