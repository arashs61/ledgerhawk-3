// @polsia:user-owned
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  addMonthsUtc,
  billingMode,
  checkNileReceipt,
  formatUsdt,
  invoiceUnits,
  NILE_RECIPIENT,
  NILE_TOKEN,
  PLANS,
  TRANSFER_TOPIC,
  tronHex,
} from '../../../src/lib/business/subscription-rules';
import {
  CreateSubscriptionInvoice,
  VerifySubscriptionInvoice,
} from '../../../src/lib/contracts/subscription';

const txId = 'a'.repeat(64);
const createdAt = new Date('2026-09-07T00:00:00Z');
const expiresAt = new Date('2026-09-07T00:30:00Z');
const now = new Date('2026-09-07T00:35:00Z');
const invoice = {
  network: 'nile',
  token: NILE_TOKEN,
  recipient: NILE_RECIPIENT,
  amountUnits: 15_000_006n,
  createdAt,
  expiresAt,
};
function evidence() {
  return {
    id: txId,
    receipt: { result: 'SUCCESS' },
    blockNumber: 1,
    blockTimeStamp: createdAt.getTime() + 60000,
    log: [
      {
        address: tronHex(NILE_TOKEN),
        topics: [
          TRANSFER_TOPIC,
          tronHex('TECx8oHvrsJd4QQLeDEJHH8YgVQWxnnyQs').padStart(64, '0'),
          tronHex(NILE_RECIPIENT).padStart(64, '0'),
        ],
        data: invoice.amountUnits.toString(16).padStart(64, '0'),
      },
    ],
  };
}

function firstEvent(raw: ReturnType<typeof evidence>) {
  const event = raw.log[0];
  if (!event) throw new Error('Test fixture has no event');
  return event;
}

describe('configuration and prices', () => {
  it('defaults off and never accepts Mainnet or misspelled configuration', () => {
    expect(billingMode({})).toBe('off');
    expect(() => billingMode({ BILLING_MODE: 'mainnet' })).toThrow();
    expect(() => billingMode({ BILLING_MODE: 'Nile' })).toThrow();
    expect(() => billingMode({ BILLING_MODE: 'nile', NODE_ENV: 'production' })).toThrow();
    expect(
      billingMode({
        BILLING_MODE: 'nile',
        NODE_ENV: 'production',
        BILLING_TEST_DEPLOYMENT: 'true',
      }),
    ).toBe('nile');
  });
  it('uses the approved prepaid totals and savings', () => {
    expect(PLANS.map((p) => p.dollars)).toEqual([15, 42, 78, 144]);
    for (const plan of PLANS) expect(plan.months * 15 - plan.dollars).toBe(plan.savings);
  });
  it('preserves all six decimal places', () => {
    expect(formatUsdt(invoiceUnits(15, 6))).toBe('15.000006');
    expect(formatUsdt(invoiceUnits(144, 999999))).toBe('144.999999');
    expect(() => invoiceUnits(15, 1000000)).toThrow();
    expect(() => invoiceUnits(15, 0)).toThrow();
  });
  it('adds calendar months and clamps month ends', () => {
    expect(addMonthsUtc(new Date('2028-01-31T10:02:03Z'), 1).toISOString()).toBe(
      '2028-02-29T10:02:03.000Z',
    );
    expect(addMonthsUtc(new Date('2028-02-29T10:02:03Z'), 12).toISOString()).toBe(
      '2029-02-28T10:02:03.000Z',
    );
  });
  it('rejects client identity, amount, network and receipt injection', () => {
    expect(
      CreateSubscriptionInvoice.safeParse({ planId: 'monthly', userId: 'someone-else' }).success,
    ).toBe(false);
    for (const extra of [{ amount: 1 }, { network: 'mainnet' }, { receipt: evidence() }])
      expect(VerifySubscriptionInvoice.safeParse({ invoiceId: 'id', txId, ...extra }).success).toBe(
        false,
      );
    expect(
      VerifySubscriptionInvoice.parse({ invoiceId: 'id', txId: txId.toUpperCase() }).txId,
    ).toBe(txId);
  });
});

describe('finalized token receipt rules', () => {
  it('accepts an exact on-time transfer even if checked after invoice expiry', () => {
    expect(checkNileReceipt(invoice, evidence(), txId, now)).toMatchObject({ eventIndex: 0 });
  });
  it('treats only an empty receipt object as pending', () => {
    expect(checkNileReceipt(invoice, {}, txId, now)).toBeNull();
    for (const raw of [null, [], { error: 'provider error' }])
      expect(() => checkNileReceipt(invoice, raw, txId, now)).toThrow();
  });
  it.each([15_000_000n, 16_000_000n, 15_000_005n, 15_000_007n])(
    'rejects rounded/wrong amount %s',
    (amount) => {
      const raw = evidence();
      firstEvent(raw).data = amount.toString(16).padStart(64, '0');
      expect(() => checkNileReceipt(invoice, raw, txId, now)).toThrow(/Expected exactly 15.000006/);
    },
  );
  it('does not accept plain TRX, failed execution or a duplicate event', () => {
    expect(() => checkNileReceipt(invoice, { id: txId, blockNumber: 1 }, txId, now)).toThrow();
    const failed = evidence();
    failed.receipt.result = 'REVERT';
    expect(() => checkNileReceipt(invoice, failed, txId, now)).toThrow();
    const batch = evidence();
    batch.log.push({ ...firstEvent(batch) });
    expect(() => checkNileReceipt(invoice, batch, txId, now)).toThrow(/single/);
  });
  it.each(['old', 'late', 'future'])('rejects a %s transfer', (kind) => {
    const raw = evidence();
    raw.blockTimeStamp =
      kind === 'old'
        ? createdAt.getTime() - 1
        : kind === 'late'
          ? expiresAt.getTime() + 1
          : now.getTime() + 1;
    expect(() => checkNileReceipt(invoice, raw, txId, now)).toThrow(/window/);
  });
  it('rejects wrong network, contract, recipient, self-transfer, mint and tx identity', () => {
    expect(() =>
      checkNileReceipt({ ...invoice, network: 'mainnet' }, evidence(), txId, now),
    ).toThrow();
    const wrongToken = evidence();
    firstEvent(wrongToken).address = tronHex(NILE_RECIPIENT);
    expect(() => checkNileReceipt(invoice, wrongToken, txId, now)).toThrow(/token/);
    const wrongRecipient = evidence();
    firstEvent(wrongRecipient).topics[2] = '0'.repeat(64);
    expect(() => checkNileReceipt(invoice, wrongRecipient, txId, now)).toThrow(/wallet/);
    const self = evidence();
    firstEvent(self).topics[1] = tronHex(NILE_RECIPIENT).padStart(64, '0');
    expect(() => checkNileReceipt(invoice, self, txId, now)).toThrow(/Self/);
    const mint = evidence();
    firstEvent(mint).topics[1] = '0'.repeat(64);
    expect(() => checkNileReceipt(invoice, mint, txId, now)).toThrow(/minted/);
    expect(() => checkNileReceipt(invoice, evidence(), 'b'.repeat(64), now)).toThrow(/identity/);
  });
  it('rejects malformed event encodings and address checksums', () => {
    const malformed = evidence();
    firstEvent(malformed).topics[1] = 'f'.repeat(64);
    expect(() => checkNileReceipt(invoice, malformed, txId, now)).toThrow(/Malformed/);
    expect(() => tronHex(`${NILE_RECIPIENT.slice(0, -1)}1`)).toThrow();
  });
});
