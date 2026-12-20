// Local stand-in for Verify.MN (VERIFY_MN_MODE=mock; refused in production by env.ts). Same interface as the live
// client; invoices live in the mock_invoices table. A payment is simulated by /api/dev/mock-pay/[invoiceId],
// which marks the invoice PAID and sends a signed callback exactly like Verify.MN would.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { mockInvoices } from "@/db/schema";
import type { AppDb } from "@/db/types";
import { VerifyError } from "./errors";
import type { CreateInvoiceBody, CreatedInvoice, CreatedReceipt, CreateReceiptBody, InvoiceStatus, VerifyClient } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Bank-app deeplinks shown on the pay page. Mock links do nothing. */
const MOCK_BANKS = ["Khan bank", "Golomt bank", "TDB online", "State bank", "Xac bank", "Most money"];

export function mockQrText(invoiceId: string) {
  return `MOCK-QPAY:${invoiceId}`;
}

export function createMockClient(db: AppDb): VerifyClient {
  function view(row: typeof mockInvoices.$inferSelect): InvoiceStatus {
    const expired = row.status === "OPEN" && row.expiresAt.getTime() < Date.now();
    return {
      invoiceId: row.invoiceId,
      status: expired ? "EXPIRED" : (row.status as InvoiceStatus["status"]),
      amount: row.amountMnt,
      description: row.description,
      paidAt: row.paidAt?.toISOString() ?? null,
      expiresAt: row.expiresAt.toISOString(),
    };
  }

  return {
    mode: "mock",
    async createInvoice(idempotencyKey: string, body: CreateInvoiceBody): Promise<CreatedInvoice> {
      if (!Number.isInteger(body.amount) || body.amount < 100 || body.amount > 100_000_000) throw new VerifyError("VALIDATION_FAILED", "amount", 400);
      if (!body.description || body.description.length > 100) throw new VerifyError("VALIDATION_FAILED", "description", 400);
      await db
        .insert(mockInvoices)
        .values({
          invoiceId: randomUUID(),
          idempotencyKey,
          amountMnt: body.amount,
          description: body.description,
          callbackUrl: body.callbackUrl ?? null,
          expiresAt: new Date(Date.now() + DAY_MS),
        })
        .onConflictDoNothing({ target: mockInvoices.idempotencyKey });
      const [row] = await db.select().from(mockInvoices).where(eq(mockInvoices.idempotencyKey, idempotencyKey));
      // Same key, different content → 422 like the real API.
      if (row.amountMnt !== body.amount || row.description !== body.description || (row.callbackUrl ?? undefined) !== body.callbackUrl) {
        throw new VerifyError("IDEMPOTENCY_CONFLICT", "idempotency key reused with a different body", 422);
      }
      return {
        ...view(row),
        qrText: mockQrText(row.invoiceId),
        qrImage: "",
        urls: MOCK_BANKS.map((name) => ({ name, logo: "", link: `#mock-${encodeURIComponent(name)}` })),
      };
    },
    async getInvoice(invoiceId: string) {
      const [row] = await db.select().from(mockInvoices).where(eq(mockInvoices.invoiceId, invoiceId));
      if (!row) throw new VerifyError("NOT_FOUND", "invoice not found", 404);
      return view(row);
    },
    createReceipt: mockCreateReceipt,
    cancelReceipt: mockCancelReceipt,
  };
}

/* ---------- eBarimt mock (in memory: dev only, receipts vanish on restart) ---------- */

const mockReceipts = new Map<string, { body: string; receipt: CreatedReceipt; returned: boolean }>();

async function mockCreateReceipt(key: string, body: CreateReceiptBody): Promise<CreatedReceipt> {
  const sum = body.items?.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  if (sum !== undefined && Math.abs(sum - body.amount) > 0.001) throw new VerifyError("VALIDATION_FAILED", "items do not add up to amount", 400);
  if (!body.items && !body.name) throw new VerifyError("VALIDATION_FAILED", "name or items required", 400);
  const seen = mockReceipts.get(key);
  if (seen) {
    if (seen.body !== JSON.stringify(body)) throw new VerifyError("IDEMPOTENCY_CONFLICT", "different body", 422);
    return { ...seen.receipt, lottery: null, qrData: null }; // replays never repeat lottery / QR
  }
  const receipt: CreatedReceipt = {
    ddtd: String(Date.now()).padStart(33, "0"),
    status: "ISSUED",
    amount: body.amount,
    vat: Math.round((body.amount / 11) * 100) / 100,
    lottery: body.customerRegNo ? null : `MK ${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
    qrData: `MOCK-EBARIMT:${key}`,
    date: new Date().toISOString().replace("T", " ").slice(0, 19),
  };
  mockReceipts.set(key, { body: JSON.stringify(body), receipt, returned: false });
  return receipt;
}

async function mockCancelReceipt(ddtd: string) {
  const entry = [...mockReceipts.values()].find((r) => r.receipt.ddtd === ddtd);
  if (!entry) throw new VerifyError("NOT_FOUND", "receipt not found", 404);
  if (entry.returned) throw new VerifyError("ALREADY_RETURNED", "already returned", 409);
  entry.returned = true;
  return { ddtd, status: "RETURNED" as const };
}

/** Dev only: the customer "pays" the mock invoice. Returns the invoice, or null if unknown / not payable. */
export async function payMockInvoice(db: AppDb, invoiceId: string) {
  const [row] = await db
    .update(mockInvoices)
    .set({ status: "PAID", paidAt: sql`now()` })
    .where(sql`${mockInvoices.invoiceId} = ${invoiceId} and ${mockInvoices.status} = 'OPEN' and ${mockInvoices.expiresAt} > now()`)
    .returning();
  return row ?? null;
}
