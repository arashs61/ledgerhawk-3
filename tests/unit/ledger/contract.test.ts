// @polsia:user-owned

import { describe, expect, it } from 'vitest';
import {
  LedgerMutationInput,
  LedgerMutationResponse,
  LedgerResponse,
} from '@/lib/contracts/ledger';

describe('ledger contracts', () => {
  it('accepts a valid USD ledger response', () => {
    const parsed = LedgerResponse.parse({
      currency: 'USD',
      transactions: [
        {
          id: 'tx_1',
          kind: 'INFLOW',
          amountCents: 250_000,
          occurredAt: '2026-07-20T12:00:00.000Z',
          description: 'Monthly retainer',
        },
      ],
      invoices: [],
    });

    expect(parsed.transactions.at(0)?.amountCents).toBe(250_000);
  });

  it('rejects non-positive money amounts', () => {
    const parsed = LedgerMutationInput.safeParse({
      action: 'create-transaction',
      kind: 'OUTFLOW',
      amountCents: 0,
      occurredAt: '2026-07-20T12:00:00.000Z',
      description: null,
    });

    expect(parsed.success).toBe(false);
  });

  it('rejects invoice due dates before the issue date', () => {
    const parsed = LedgerMutationInput.safeParse({
      action: 'create-invoice',
      clientName: 'Northside Co.',
      amountCents: 185_000,
      issuedAt: '2026-07-20T12:00:00.000Z',
      dueAt: '2026-07-19T12:00:00.000Z',
    });

    expect(parsed.success).toBe(false);
  });

  it('accepts an owner-scoped invoice status change payload', () => {
    const parsed = LedgerMutationInput.parse({
      action: 'update-invoice-status',
      invoiceId: 'inv_1',
      status: 'PAID',
    });

    expect(parsed.action).toBe('update-invoice-status');
    if (parsed.action !== 'update-invoice-status') throw new Error('Unexpected mutation action');
    expect(parsed.status).toBe('PAID');
  });

  it('pins mutation responses to known actions', () => {
    const parsed = LedgerMutationResponse.parse({
      ok: true,
      id: 'tx_1',
      action: 'create-transaction',
    });

    expect(parsed.ok).toBe(true);
  });
});
