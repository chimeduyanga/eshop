// Verify.MN QPay API shapes (https://verify.mn/openapi.json, docs/qpay-invoice.md, docs/qpay-status.md; read 2026-12-18).
// Base URL https://api.verify.mn, auth "Authorization: Bearer vrf_…". No sandbox exists.

export type QpayInvoiceStatus = "OPEN" | "PAID" | "EXPIRED";

export type CreateInvoiceBody = {
  /** Whole tögrög, 100 – 100,000,000. */
  amount: number;
  /** 1–100 chars, shown on the bank statement. */
  description: string;
  /** https only; omitted → no callback, we rely on polling + cron. */
  callbackUrl?: string;
};

export type QpayUrl = { name: string; logo: string; link: string };

export type CreatedInvoice = {
  invoiceId: string;
  status: QpayInvoiceStatus;
  amount: number;
  description: string;
  qrText: string;
  /** Base64 PNG (may be empty in mock mode). */
  qrImage: string;
  urls: QpayUrl[];
  expiresAt: string;
};

export type InvoiceStatus = {
  invoiceId: string;
  status: QpayInvoiceStatus;
  amount: number;
  description: string;
  paidAt: string | null;
  expiresAt: string;
};

// eBarimt (docs/ebarimt-receipt.md, docs/errors.md; read 2026-12-18).
// - Same Idempotency-Key + identical body (field order included) → the earlier receipt; replays return lottery/qrData = null.
// - RESULT_UNKNOWN / THIRD_PARTY / timeout / 5xx → send again with the SAME key and body (within 24 h).
// - lottery and qrData come back once and must NOT be stored: show them to the customer directly.
// - Cancelling returns the whole receipt (no partial returns): to change the amount, cancel and issue a new one.

export type ReceiptItem = { name: string; qty: number; unitPrice: number };

export type CreateReceiptBody = {
  /** Total, VAT included. */
  amount: number;
  /** Required unless items are sent. */
  name?: string;
  /** 7 digits → organisation receipt. */
  customerRegNo?: string;
  /** 8 digits → posted to that citizen's eBarimt account. */
  consumerNo?: string;
  paymentCode?: "BANK_TRANSFER" | "BANK_TRANSFER_QPAY" | "PAYMENT_CARD" | "CASH";
  items?: ReceiptItem[];
};

export type CreatedReceipt = {
  ddtd: string;
  status: "ISSUED";
  amount: number;
  vat: number;
  /** Only in the first response; absent for organisation receipts. Never store. */
  lottery: string | null;
  /** Only in the first response. Never store. */
  qrData: string | null;
  date: string;
};

/** What the payment code needs from Verify.MN. The live client and the mock both implement it. */
export interface VerifyClient {
  readonly mode: "live" | "mock";
  /** Same key + same body → the same invoice (Verify.MN idempotency). */
  createInvoice(idempotencyKey: string, body: CreateInvoiceBody, opts?: { timeoutMs?: number }): Promise<CreatedInvoice>;
  getInvoice(invoiceId: string, opts?: { timeoutMs?: number }): Promise<InvoiceStatus>;
  createReceipt(idempotencyKey: string, body: CreateReceiptBody, opts?: { timeoutMs?: number }): Promise<CreatedReceipt>;
  cancelReceipt(ddtd: string, opts?: { timeoutMs?: number }): Promise<{ ddtd: string; status: "RETURNED" }>;
}
