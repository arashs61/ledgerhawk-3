// @polsia:user-owned — session-owned persistent billing. Never accepts a client user ID.
import 'server-only';
import { createHash } from 'node:crypto';
import { Prisma, type SubscriptionInvoice, type SubscriptionPayment } from '@prisma/client';
import { SubscriptionState, type SubscriptionStateValue } from '@/lib/contracts/subscription';
import { prisma } from '@/lib/db';
import { checkNileToken, readNileReceipt } from './subscription-provider';
import {
  addMonthsUtc,
  BillingError,
  billingMode,
  checkNileReceipt,
  formatUsdt,
  INVOICE_WINDOW_MS,
  invoiceUnits,
  NILE_ENDPOINT,
  NILE_RECIPIENT,
  NILE_TOKEN,
  PLANS,
  RECONCILE_WINDOW_MS,
} from './subscription-rules';

async function atomic<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 10000,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2002'].includes(error.code) &&
        attempt < 2
      )
        continue;
      throw error;
    }
  }
  throw new BillingError('BUSY', 'Another request is in progress. Try again.', 409);
}

function requireNile() {
  if (billingMode(process.env) !== 'nile')
    throw new BillingError(
      'BILLING_DISABLED',
      'Subscription checkout is not open. Do not send any funds.',
      503,
    );
}

async function rateLimit(userId: string, action: 'create' | 'verify') {
  const window = BigInt(Math.floor(Date.now() / 60_000));
  const digest = createHash('sha256').update(userId).digest('hex');
  // Fixed keys bound storage per account; global budget also bounds upstream use.
  await atomic(async (tx) => {
    for (const [key, limit] of [
      [`${action}:${digest}`, action === 'create' ? 3 : 6],
      ['provider:global', 20],
    ] as const) {
      const prior = await tx.subscriptionRateLimit.findUnique({ where: { key } });
      const count = prior?.window === window ? prior.count + 1 : 1;
      if (count > limit)
        throw new BillingError(
          'RATE_LIMIT',
          'Too many checks. Wait one minute before trying again.',
          429,
        );
      await tx.subscriptionRateLimit.upsert({
        where: { key },
        create: { key, window, count },
        update: { window, count },
      });
    }
  });
}

function invoiceView(
  row: SubscriptionInvoice & { payment: SubscriptionPayment | null },
  now: Date,
) {
  return {
    id: row.id,
    planId: row.planId,
    amount: formatUsdt(row.amountUnits),
    network: row.network,
    recipient: row.recipient,
    token: row.token,
    status: row.status === 'OPEN' && row.expiresAt <= now ? 'EXPIRED' : row.status,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    txId: row.payment?.txId ?? null,
  };
}

export async function subscriptionState(userId: string): Promise<SubscriptionStateValue> {
  const mode = billingMode(process.env);
  if (mode === 'off')
    return SubscriptionState.parse({
      mode,
      plans: PLANS,
      active: false,
      expiresAt: null,
      invoice: null,
    });
  const now = new Date();
  const [membership, invoice] = await Promise.all([
    prisma.subscriptionMembership.findUnique({
      where: { userId_network: { userId, network: mode } },
    }),
    prisma.subscriptionInvoice.findFirst({
      where: { userId, network: mode },
      orderBy: { createdAt: 'desc' },
      include: { payment: true },
    }),
  ]);
  return SubscriptionState.parse({
    mode,
    plans: PLANS,
    active: !!membership && membership.expiresAt > now,
    expiresAt: membership?.expiresAt.toISOString() ?? null,
    invoice: invoice ? invoiceView(invoice, now) : null,
  });
}

export async function createSubscriptionInvoice(userId: string, planId: string) {
  requireNile();
  const plan = PLANS.find((p) => p.id === planId);
  if (!plan) throw new BillingError('PLAN', 'Choose a subscription plan.', 400);
  await rateLimit(userId, 'create');
  await checkNileToken();
  await atomic(async (tx) => {
    const now = new Date();
    const openKey = `nile:${userId}`;
    await tx.subscriptionInvoice.updateMany({
      where: { userId, network: 'nile', status: 'OPEN', expiresAt: { lte: now } },
      data: { status: 'EXPIRED', openKey: null },
    });
    const existing = await tx.subscriptionInvoice.findUnique({ where: { openKey } });
    if (existing) {
      if (existing.planId !== planId)
        throw new BillingError(
          'OPEN_INVOICE',
          'An invoice is already open. Complete it or wait until it expires before changing plans.',
        );
      return;
    }
    const counter = await tx.subscriptionCounter.upsert({
      where: { id: 'nile-fraction' },
      create: { id: 'nile-fraction', value: 1 },
      update: { value: { increment: 1 } },
    });
    const invoice = await tx.subscriptionInvoice.create({
      data: {
        userId,
        network: 'nile',
        planId,
        months: plan.months,
        amountUnits: invoiceUnits(plan.dollars, counter.value),
        recipient: NILE_RECIPIENT,
        token: NILE_TOKEN,
        openKey,
        createdAt: now,
        expiresAt: new Date(now.getTime() + INVOICE_WINDOW_MS),
      },
    });
    await tx.subscriptionAudit.create({
      data: { userId, invoiceId: invoice.id, code: 'INVOICE_CREATED' },
    });
  });
  return subscriptionState(userId);
}

export async function verifySubscriptionInvoice(userId: string, invoiceId: string, txId: string) {
  requireNile();
  const initial = await prisma.subscriptionInvoice.findFirst({
    where: { id: invoiceId, userId, network: 'nile' },
    include: { payment: true },
  });
  if (!initial) throw new BillingError('INVOICE_NOT_FOUND', 'Invoice not found.', 404);
  if (initial.payment) {
    if (initial.payment.txId !== txId)
      throw new BillingError(
        'ALREADY_PAID',
        'This invoice was already paid using another transaction.',
      );
    return {
      status: 'already_paid' as const,
      grantedUntil: initial.payment.grantedUntil.toISOString(),
    };
  }
  if (Date.now() > initial.expiresAt.getTime() + RECONCILE_WINDOW_MS)
    throw new BillingError(
      'REVIEW_REQUIRED',
      'This invoice is too old for automatic verification. Do not send again; keep the invoice and transaction hash for review.',
    );
  await rateLimit(userId, 'verify');
  // Network I/O is outside the database transaction. All evidence is rechecked below.
  const raw = await readNileReceipt(txId);
  return atomic(async (tx) => {
    const now = new Date();
    const invoice = await tx.subscriptionInvoice.findFirst({
      where: { id: invoiceId, userId, network: 'nile' },
      include: { payment: true },
    });
    if (!invoice) throw new BillingError('INVOICE_NOT_FOUND', 'Invoice not found.', 404);
    if (invoice.payment) {
      if (invoice.payment.txId !== txId)
        throw new BillingError('ALREADY_PAID', 'This invoice was already paid.');
      return {
        status: 'already_paid' as const,
        grantedUntil: invoice.payment.grantedUntil.toISOString(),
      };
    }
    if (now.getTime() > invoice.expiresAt.getTime() + RECONCILE_WINDOW_MS)
      throw new BillingError(
        'REVIEW_REQUIRED',
        'Automatic verification has closed. Keep your transaction hash for review.',
      );
    const used = await tx.subscriptionPayment.findUnique({
      where: { network_txId: { network: 'nile', txId } },
    });
    if (used)
      throw new BillingError(
        'TRANSACTION_USED',
        'This transaction has already been applied to an invoice.',
      );
    const receipt = checkNileReceipt(invoice, raw, txId, now);
    if (!receipt) return { status: 'pending' as const, grantedUntil: null };
    const membershipKey = { userId, network: 'nile' };
    const membership = await tx.subscriptionMembership.findUnique({
      where: { userId_network: membershipKey },
    });
    const startsAt = membership && membership.expiresAt > now ? membership.expiresAt : now;
    const grantedUntil = addMonthsUtc(startsAt, invoice.months);
    await tx.subscriptionPayment.create({
      data: {
        invoiceId,
        network: 'nile',
        txId,
        eventIndex: receipt.eventIndex,
        evidence: {
          endpoint: NILE_ENDPOINT,
          network: 'nile',
          receipt: raw as Prisma.InputJsonValue,
        },
        paidAt: now,
        grantedUntil,
      },
    });
    await tx.subscriptionInvoice.update({
      where: { id: invoiceId },
      data: { status: 'PAID', openKey: null },
    });
    await tx.subscriptionMembership.upsert({
      where: { userId_network: membershipKey },
      create: { ...membershipKey, expiresAt: grantedUntil },
      update: { expiresAt: grantedUntil },
    });
    await tx.subscriptionAudit.create({
      data: { userId, invoiceId, txId, code: 'NILE_PAYMENT_ACCEPTED' },
    });
    return { status: 'paid' as const, grantedUntil: grantedUntil.toISOString() };
  });
}

export async function requireSubscription(userId: string): Promise<void> {
  const mode = billingMode(process.env);
  if (mode === 'off') return; // Preserve the existing free app until billing is enabled deliberately.
  const membership = await prisma.subscriptionMembership.findUnique({
    where: { userId_network: { userId, network: mode } },
  });
  if (!membership || membership.expiresAt <= new Date())
    throw new BillingError(
      'SUBSCRIPTION_REQUIRED',
      'Nile test access is not active. Open Subscription to complete the test.',
      402,
    );
}
