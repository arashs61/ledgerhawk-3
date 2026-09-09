// @polsia:user-owned — pure, independently testable billing rules.
import { createHash } from 'node:crypto';
import { z } from 'zod';

export const PLANS = [
  { id: 'monthly', months: 1, dollars: 15, savings: 0 },
  { id: 'quarterly', months: 3, dollars: 42, savings: 3 },
  { id: 'half-year', months: 6, dollars: 78, savings: 12 },
  { id: 'yearly', months: 12, dollars: 144, savings: 36 },
] as const;
export const NILE_TOKEN = 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf';
export const NILE_RECIPIENT = 'TCU83hZPBtbk7XoXkSV3wgVar1owYw8bcS';
export const NILE_ENDPOINT = 'https://nile.trongrid.io';
export const TRANSFER_TOPIC = 'ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
export const INVOICE_WINDOW_MS = 30 * 60_000;
export const RECONCILE_WINDOW_MS = 24 * 60 * 60_000;

export class BillingError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 409,
  ) {
    super(message);
    this.name = 'BillingError';
  }
}

export function billingMode(env: Record<string, string | undefined>) {
  const mode = env.BILLING_MODE ?? 'off';
  if (mode === 'off') return mode;
  // This release intentionally contains no Mainnet activation path.
  if (
    mode !== 'nile' ||
    (env.NODE_ENV === 'production' && env.BILLING_TEST_DEPLOYMENT !== 'true')
  ) {
    throw new BillingError(
      'BILLING_UNAVAILABLE',
      'Billing is not configured for this deployment.',
      503,
    );
  }
  return mode;
}

export function formatUsdt(units: bigint): string {
  if (units < 0n) throw new Error('Negative token amount');
  return `${units / 1_000_000n}.${(units % 1_000_000n).toString().padStart(6, '0')}`;
}

export function invoiceUnits(dollars: number, sequence: number): bigint {
  if (
    !Number.isSafeInteger(dollars) ||
    dollars < 1 ||
    !Number.isSafeInteger(sequence) ||
    sequence < 1 ||
    sequence > 999_999
  ) {
    throw new BillingError('INVOICE_CAPACITY', 'New invoices are temporarily unavailable.', 503);
  }
  return BigInt(dollars) * 1_000_000n + BigInt(sequence);
}

export function addMonthsUtc(date: Date, months: number): Date {
  if (![1, 3, 6, 12].includes(months)) throw new Error('Unsupported duration');
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const end = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, end));
  return result;
}

export function tronHex(address: string): string {
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) throw new Error('Invalid TRON address');
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let n = 0n;
  for (const char of address) n = n * 58n + BigInt(alphabet.indexOf(char));
  const bytes = Buffer.from(n.toString(16).padStart(50, '0'), 'hex');
  const payload = bytes.subarray(0, 21);
  const hash = createHash('sha256').update(createHash('sha256').update(payload).digest()).digest();
  if (bytes.length !== 25 || payload[0] !== 0x41 || !hash.subarray(0, 4).equals(bytes.subarray(21)))
    throw new Error('Invalid TRON checksum');
  return payload.subarray(1).toString('hex');
}

const Receipt = z.object({
  id: z.string(),
  result: z.string().optional(),
  receipt: z.object({ result: z.string() }),
  blockNumber: z.number().int().positive().safe(),
  blockTimeStamp: z.number().int().positive().safe(),
  log: z.array(z.object({ address: z.string(), topics: z.array(z.string()), data: z.string() })),
});
export type InvoiceEvidenceTarget = {
  network: string;
  token: string;
  recipient: string;
  amountUnits: bigint;
  createdAt: Date;
  expiresAt: Date;
};

// Only call with a response fetched by the server from the pinned SolidityNode.
// A client-supplied receipt or a wallet screenshot is never evidence.
export function checkNileReceipt(
  invoice: InvoiceEvidenceTarget,
  raw: unknown,
  txId: string,
  now: Date,
) {
  if (
    invoice.network !== 'nile' ||
    invoice.token !== NILE_TOKEN ||
    invoice.recipient !== NILE_RECIPIENT
  )
    throw new BillingError('NETWORK', 'This invoice is not a supported Nile invoice.');
  if (!/^[0-9a-f]{64}$/.test(txId))
    throw new BillingError('TX_ID', 'Invalid transaction hash.', 400);
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && Object.keys(raw).length === 0)
    return null;
  const parsed = Receipt.safeParse(raw);
  if (!parsed.success)
    throw new BillingError(
      'RECEIPT_INVALID',
      'No valid USDT receipt was returned. TRX transfers cannot pay this invoice.',
    );
  const receipt = parsed.data;
  if (receipt.id !== txId)
    throw new BillingError('RECEIPT_INVALID', 'Transaction identity does not match.');
  if (receipt.receipt.result !== 'SUCCESS' || receipt.result === 'FAILED')
    throw new BillingError('EXECUTION_FAILED', 'The token transfer did not succeed.');
  if (
    receipt.blockTimeStamp > now.getTime() ||
    receipt.blockTimeStamp < invoice.createdAt.getTime() ||
    receipt.blockTimeStamp > invoice.expiresAt.getTime()
  )
    throw new BillingError(
      'PAYMENT_WINDOW',
      'The transfer was made outside this invoice payment window. Do not send again; keep the transaction hash for review.',
    );
  const transfers = receipt.log
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => event.topics[0]?.toLowerCase() === TRANSFER_TOPIC);
  if (transfers.length !== 1)
    throw new BillingError(
      'TRANSFER_COUNT',
      'Only a single USDT transfer is supported, not a batch.',
    );
  const transfer = transfers[0];
  if (!transfer) throw new BillingError('RECEIPT_INVALID', 'Missing transfer.');
  const event = transfer.event;
  const contract = event.address.toLowerCase().replace(/^41(?=[0-9a-f]{40}$)/, '');
  if (contract !== tronHex(invoice.token))
    throw new BillingError('WRONG_TOKEN', 'Use Nile test USDT, not TRX or a different token.');
  if (
    event.topics.length !== 3 ||
    !event.topics.slice(1).every((v) => /^0{24}[0-9a-f]{40}$/i.test(v)) ||
    !/^[0-9a-f]{64}$/i.test(event.data)
  )
    throw new BillingError('RECEIPT_INVALID', 'Malformed transfer event.');
  const sender = event.topics[1]?.slice(24).toLowerCase();
  const recipient = event.topics[2]?.slice(24).toLowerCase();
  if (recipient !== tronHex(invoice.recipient))
    throw new BillingError('WRONG_RECIPIENT', 'The transfer went to a different wallet.');
  if (!sender || sender === recipient || /^0+$/.test(sender))
    throw new BillingError(
      'WRONG_SENDER',
      'Self-transfers and minted tokens cannot pay an invoice.',
    );
  if (BigInt(`0x${event.data}`) !== invoice.amountUnits)
    throw new BillingError(
      'AMOUNT_MISMATCH',
      `Expected exactly ${formatUsdt(invoice.amountUnits)} test USDT. This payment was not accepted. Do not send again; keep the transaction hash for review.`,
    );
  return { eventIndex: transfer.index, blockTime: new Date(receipt.blockTimeStamp) };
}
