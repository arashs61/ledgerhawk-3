// @polsia:user-owned
// @vitest-environment node

// biome-ignore lint/style/noRestrictedImports: The isolated integration harness must inspect its disposable database directly.
import { PrismaClient } from '@prisma/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NILE_RECIPIENT,
  NILE_TOKEN,
  TRANSFER_TOPIC,
  tronHex,
} from '../../../src/lib/business/subscription-rules';

const provider = vi.hoisted(() => ({ token: vi.fn(), receipt: vi.fn() }));
vi.mock('@/lib/business/subscription-provider', () => ({
  checkNileToken: provider.token,
  readNileReceipt: provider.receipt,
}));

// The launcher creates a brand-new in-memory database, binds loopback port 0,
// and supplies a distinct URL. Never connect using the application's saved env.
const testUrl = process.env.BILLING_TEST_DATABASE_URL;
const local = testUrl ? new URL(testUrl) : null;
if (
  local &&
  (local.hostname !== '127.0.0.1' ||
    local.pathname !== '/postgres' ||
    local.searchParams.get('connection_limit') !== '1')
)
  throw new Error('Refusing non-local test database');
const suite = testUrl ? describe : describe.skip;
const client = testUrl ? new PrismaClient({ datasources: { db: { url: testUrl } } }) : null;

async function testDb() {
  if (!client) throw new Error('Run through tests/postgres/run.mjs');
  return client;
}
function successfulReceipt(amount: bigint, createdAt: string, txId = 'a'.repeat(64)) {
  return {
    id: txId,
    receipt: { result: 'SUCCESS' },
    blockNumber: 123,
    blockTimeStamp: new Date(createdAt).getTime(),
    log: [
      {
        address: tronHex(NILE_TOKEN),
        topics: [
          TRANSFER_TOPIC,
          tronHex('TECx8oHvrsJd4QQLeDEJHH8YgVQWxnnyQs').padStart(64, '0'),
          tronHex(NILE_RECIPIENT).padStart(64, '0'),
        ],
        data: amount.toString(16).padStart(64, '0'),
      },
    ],
  };
}
function units(value: string) {
  return BigInt(value.replace('.', ''));
}

suite('persistent subscription ledger on an isolated PostgreSQL-compatible database', () => {
  let service: typeof import('../../../src/lib/business/subscriptions');
  beforeAll(async () => {
    if (!testUrl) throw new Error('Missing isolated test URL');
    vi.stubEnv('DATABASE_URL', testUrl);
    vi.stubEnv('BILLING_MODE', 'nile');
    service = await import('../../../src/lib/business/subscriptions');
  });
  beforeEach(async () => {
    const db = await testDb();
    await db.subscriptionAudit.deleteMany();
    await db.subscriptionPayment.deleteMany();
    await db.subscriptionInvoice.deleteMany();
    await db.subscriptionMembership.deleteMany();
    await db.subscriptionCounter.deleteMany();
    await db.subscriptionRateLimit.deleteMany();
    provider.token.mockReset().mockResolvedValue(undefined);
    provider.receipt.mockReset();
    vi.stubEnv('BILLING_MODE', 'nile');
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    if (client) await client.$disconnect();
    const { prisma } = await import('../../../src/lib/db');
    await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  async function create(user = 'customer-a') {
    const state = await service.createSubscriptionInvoice(user, 'monthly');
    if (!state.invoice) throw new Error('No invoice created');
    return state.invoice;
  }
  it('persists unique exact amounts and returns the existing open invoice on retry', async () => {
    const first = await create();
    const second = await create();
    const other = await create('customer-b');
    expect(second.id).toBe(first.id);
    expect(first.amount).toBe('15.000001');
    expect(other.amount).toBe('15.000002');
    await expect((await testDb()).subscriptionInvoice.count()).resolves.toBe(2);
  });
  it('records payment, receipt, membership and audit atomically; replay does not extend access', async () => {
    const invoice = await create();
    const txId = 'a'.repeat(64);
    provider.receipt.mockResolvedValue(
      successfulReceipt(units(invoice.amount), invoice.createdAt, txId),
    );
    const paid = await service.verifySubscriptionInvoice('customer-a', invoice.id, txId);
    const replay = await service.verifySubscriptionInvoice('customer-a', invoice.id, txId);
    expect(paid.status).toBe('paid');
    expect(replay.status).toBe('already_paid');
    expect(replay.grantedUntil).toBe(paid.grantedUntil);
    expect(provider.receipt).toHaveBeenCalledTimes(1);
    const db = await testDb();
    expect(await db.subscriptionPayment.count()).toBe(1);
    expect(await db.subscriptionMembership.count()).toBe(1);
    expect(await db.subscriptionAudit.count({ where: { code: 'NILE_PAYMENT_ACCEPTED' } })).toBe(1);
    await expect(service.requireSubscription('customer-a')).resolves.toBeUndefined();
    await expect(service.requireSubscription('customer-b')).rejects.toMatchObject({
      code: 'SUBSCRIPTION_REQUIRED',
    });
  });
  it('rejects other-account invoices before a provider request', async () => {
    const invoice = await create();
    await expect(
      service.verifySubscriptionInvoice('customer-b', invoice.id, 'a'.repeat(64)),
    ).rejects.toMatchObject({ status: 404 });
    expect(provider.receipt).not.toHaveBeenCalled();
  });
  it('rejects underpayment and overpayment without a membership or payment record', async () => {
    const invoice = await create();
    for (const amount of [15_000_000n, 16_000_000n]) {
      provider.receipt.mockResolvedValue(successfulReceipt(amount, invoice.createdAt));
      await expect(
        service.verifySubscriptionInvoice('customer-a', invoice.id, 'a'.repeat(64)),
      ).rejects.toMatchObject({ code: 'AMOUNT_MISMATCH' });
    }
    const db = await testDb();
    expect(await db.subscriptionPayment.count()).toBe(0);
    expect(await db.subscriptionMembership.count()).toBe(0);
  });
  it('does not grant access when the provider is pending or unavailable', async () => {
    const invoice = await create();
    provider.receipt.mockResolvedValue({});
    expect(
      (await service.verifySubscriptionInvoice('customer-a', invoice.id, 'a'.repeat(64))).status,
    ).toBe('pending');
    provider.receipt.mockRejectedValue(new Error('provider down'));
    await expect(
      service.verifySubscriptionInvoice('customer-a', invoice.id, 'a'.repeat(64)),
    ).rejects.toThrow();
    expect(await (await testDb()).subscriptionMembership.count()).toBe(0);
  });
  it('never reuses an already paid transaction for a new invoice', async () => {
    const first = await create();
    provider.receipt.mockResolvedValue(successfulReceipt(units(first.amount), first.createdAt));
    await service.verifySubscriptionInvoice('customer-a', first.id, 'a'.repeat(64));
    const second = await create();
    await expect(
      service.verifySubscriptionInvoice('customer-a', second.id, 'a'.repeat(64)),
    ).rejects.toMatchObject({ code: 'TRANSACTION_USED' });
    expect(await (await testDb()).subscriptionPayment.count()).toBe(1);
  });
  it('rolls all payment writes back if the final audit insert fails', async () => {
    const invoice = await create();
    provider.receipt.mockResolvedValue(successfulReceipt(units(invoice.amount), invoice.createdAt));
    const db = await testDb();
    // Static test DDL in the disposable database only; no production table is touched.
    await db.$executeRaw`ALTER TABLE "SubscriptionAudit" ADD CONSTRAINT "test_reject_paid" CHECK ("code" <> 'NILE_PAYMENT_ACCEPTED')`;
    try {
      await expect(
        service.verifySubscriptionInvoice('customer-a', invoice.id, 'a'.repeat(64)),
      ).rejects.toThrow();
    } finally {
      await db.$executeRaw`ALTER TABLE "SubscriptionAudit" DROP CONSTRAINT "test_reject_paid"`;
    }
    expect(await db.subscriptionPayment.count()).toBe(0);
    expect(await db.subscriptionMembership.count()).toBe(0);
    expect((await db.subscriptionInvoice.findUnique({ where: { id: invoice.id } }))?.status).toBe(
      'OPEN',
    );
  });
  it('keeps rate limits in the database and checks missing memberships server-side', async () => {
    const invoice = await create();
    provider.receipt.mockResolvedValue({});
    for (let i = 0; i < 6; i++)
      await service.verifySubscriptionInvoice('customer-a', invoice.id, 'a'.repeat(64));
    await expect(
      service.verifySubscriptionInvoice('customer-a', invoice.id, 'a'.repeat(64)),
    ).rejects.toMatchObject({ status: 429 });
    expect(provider.receipt).toHaveBeenCalledTimes(6);
    expect(await (await testDb()).subscriptionRateLimit.count()).toBeGreaterThan(0);
  });
  it('leaves existing app access unchanged when billing is off and fails closed for Mainnet', async () => {
    vi.stubEnv('BILLING_MODE', 'off');
    await expect(service.requireSubscription('unpaid')).resolves.toBeUndefined();
    await expect(service.createSubscriptionInvoice('unpaid', 'monthly')).rejects.toMatchObject({
      code: 'BILLING_DISABLED',
    });
    vi.stubEnv('BILLING_MODE', 'mainnet');
    await expect(service.requireSubscription('unpaid')).rejects.toMatchObject({ status: 503 });
  });
});
