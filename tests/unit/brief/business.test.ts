// @polsia:user-owned — Vitest unit tests for the pure aggregation functions in
// src/lib/business/brief.ts. No DB or auth required.

import { describe, expect, it } from 'vitest';
import {
  aggregateTransactions,
  buildResponse,
  formatUsd,
  type InvoiceRow,
  runwayWeeks,
  type TxRow,
  topAtRisk,
  weekWindow,
} from '@/lib/business/brief';

const monday = (iso: string) => new Date(iso);

describe('weekWindow', () => {
  it('returns the same Mon→next Mon when called on a Monday 00:00 UTC', () => {
    const w = weekWindow(monday('2026-06-01T00:00:00.000Z'));
    expect(w.start.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-06-08T00:00:00.000Z');
  });

  it('rolls back to Monday when called mid-week', () => {
    const w = weekWindow(monday('2026-06-03T15:30:00.000Z')); // Wed 15:30
    expect(w.start.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-06-08T00:00:00.000Z');
  });

  it('rolls back to the previous Monday on Sunday', () => {
    const w = weekWindow(monday('2026-06-07T23:59:00.000Z')); // Sun 23:59
    expect(w.start.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-06-08T00:00:00.000Z');
  });

  it('crosses a month boundary cleanly', () => {
    const w = weekWindow(monday('2026-05-31T12:00:00.000Z')); // Sun mid
    expect(w.start.toISOString()).toBe('2026-05-25T00:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-06-01T00:00:00.000Z');
  });
});

describe('aggregateTransactions', () => {
  const w = weekWindow(monday('2026-06-03T12:00:00.000Z'));
  const tx = (kind: 'INFLOW' | 'OUTFLOW', cents: number, iso: string): TxRow => ({
    id: iso,
    userId: 'u',
    kind,
    amountCents: cents,
    occurredAt: new Date(iso),
    weekStart: w.start,
    description: null,
  });

  it('sums only rows inside the window', () => {
    const rows: TxRow[] = [
      tx('INFLOW', 100_00, '2026-06-02T10:00:00.000Z'), // in
      tx('INFLOW', 50_00, '2026-06-05T10:00:00.000Z'), // in
      tx('INFLOW', 999_99, '2026-05-25T10:00:00.000Z'), // out — May prev week
      tx('OUTFLOW', 30_00, '2026-06-04T10:00:00.000Z'), // in
      tx('OUTFLOW', 999_99, '2026-06-08T10:00:00.000Z'), // out — boundary exclusive
    ];
    const got = aggregateTransactions(rows, w);
    expect(got.inflowCents).toBe(150_00);
    expect(got.outflowCents).toBe(30_00);
  });

  it('returns zeros for an empty window', () => {
    const got = aggregateTransactions([], w);
    expect(got.inflowCents).toBe(0);
    expect(got.outflowCents).toBe(0);
  });
});

describe('topAtRisk', () => {
  const now = monday('2026-06-08T10:00:00.000Z');
  const inv = (
    id: string,
    status: InvoiceRow['status'],
    dueAt: string,
    cents: number,
  ): InvoiceRow => ({
    id,
    userId: 'u',
    clientName: id,
    amountCents: cents,
    issuedAt: new Date(dueAt),
    dueAt: new Date(dueAt),
    status,
    lastReminderAt: null,
    promisedAt: null,
  });

  it('excludes PAID and VOID', () => {
    const rows: InvoiceRow[] = [
      inv('paid', 'PAID', '2026-05-01T00:00:00.000Z', 100_00),
      inv('void', 'VOID', '2026-05-01T00:00:00.000Z', 100_00),
      inv('open', 'OPEN', '2026-06-01T00:00:00.000Z', 100_00),
    ];
    const got = topAtRisk(rows, now);
    expect(got.map((r) => r.id)).toEqual(['open']);
  });

  it('orders by (dueAt asc, amountCents desc)', () => {
    const rows: InvoiceRow[] = [
      inv('a', 'OPEN', '2026-06-10T00:00:00.000Z', 100_00), // later, smaller
      inv('b', 'OPEN', '2026-06-05T00:00:00.000Z', 50_00), // earlier, smaller
      inv('c', 'OVERDUE', '2026-06-05T00:00:00.000Z', 200_00), // earlier, larger → 1st
      inv('d', 'OPEN', '2026-06-04T00:00:00.000Z', 1_00), // earliest → 1st
    ];
    const got = topAtRisk(rows, now);
    expect(got.map((r) => r.id)).toEqual(['d', 'c', 'b', 'a']);
  });

  it('caps at 5', () => {
    const rows: InvoiceRow[] = Array.from({ length: 8 }, (_, i) =>
      inv(`i${i}`, 'OPEN', `2026-06-0${i + 1}T00:00:00.000Z`, (i + 1) * 100),
    );
    const got = topAtRisk(rows, now);
    expect(got.length).toBe(5);
    // earliest five
    expect(got.map((r) => r.id)).toEqual(['i0', 'i1', 'i2', 'i3', 'i4']);
  });
});

describe('runwayWeeks', () => {
  it('returns 0 when there is no recent outflow', () => {
    expect(runwayWeeks(50_000_00, 0, 4)).toBe(0);
  });

  it('is large when cash is large and burn is small', () => {
    // 80000 / (4000/4) = 80
    expect(runwayWeeks(80_000_00, 4000_00, 4)).toBe(80);
  });

  it('is small when burn dwarfs cash', () => {
    // 2000 / (8000/4) = 1
    expect(runwayWeeks(2000_00, 8000_00, 4)).toBe(1);
  });

  it('handles an invalid sample window', () => {
    // weeks=0 falls back to sample=1 week, so the function is still finite.
    // 50000 / (10000 / 1) = 5
    expect(runwayWeeks(50_000_00, 10_000_00, 0)).toBe(5);
  });
});

describe('formatUsd', () => {
  it('formats cents with thousands and two decimals', () => {
    expect(formatUsd(0)).toBe('$0.00');
    expect(formatUsd(50)).toBe('$0.50');
    expect(formatUsd(184_20)).toBe('$184.20');
    expect(formatUsd(1_234_567_89)).toBe('$1,234,567.89');
  });

  it('signs negative values', () => {
    expect(formatUsd(-791_00)).toBe('-$791.00');
  });
});

describe('buildResponse', () => {
  it('shapes a contract-valid brief from raw rows', () => {
    const now = monday('2026-06-08T10:00:00.000Z');
    // 2026-06-08 is itself a Monday, so the current week starts today.
    const start = new Date('2026-06-08T00:00:00.000Z');
    const tx: TxRow[] = [
      {
        id: 't1',
        userId: 'u',
        kind: 'INFLOW',
        amountCents: 18_420_00,
        occurredAt: new Date('2026-06-09T10:00:00.000Z'),
        weekStart: start,
        description: null,
      },
      {
        id: 't2',
        userId: 'u',
        kind: 'OUTFLOW',
        amountCents: 7_910_00,
        occurredAt: new Date('2026-06-11T10:00:00.000Z'),
        weekStart: start,
        description: null,
      },
    ];
    const invoices: InvoiceRow[] = [
      {
        id: 'i1',
        userId: 'u',
        clientName: 'Striker',
        amountCents: 420_000,
        issuedAt: new Date('2026-04-30T00:00:00.000Z'),
        dueAt: new Date('2026-05-04T00:00:00.000Z'),
        status: 'OVERDUE',
        lastReminderAt: null,
        promisedAt: null,
      },
      {
        id: 'i2',
        userId: 'u',
        clientName: 'Northside',
        amountCents: 185_000,
        issuedAt: new Date('2026-05-10T00:00:00.000Z'),
        dueAt: new Date('2026-05-18T00:00:00.000Z'),
        status: 'OPEN',
        lastReminderAt: null,
        promisedAt: null,
      },
      {
        id: 'i3',
        userId: 'u',
        clientName: 'Lumen',
        amountCents: 360_000,
        issuedAt: new Date('2026-05-18T00:00:00.000Z'),
        dueAt: new Date('2026-05-25T00:00:00.000Z'),
        status: 'OPEN',
        lastReminderAt: null,
        promisedAt: null,
      },
      {
        id: 'i4',
        userId: 'u',
        clientName: 'Paid Co',
        amountCents: 900_00,
        issuedAt: new Date('2026-04-01T00:00:00.000Z'),
        dueAt: new Date('2026-04-15T00:00:00.000Z'),
        status: 'PAID',
        lastReminderAt: null,
        promisedAt: null,
      },
    ];

    const shape = buildResponse({
      now,
      transactions: tx,
      invoices,
      recentOutflowsCents: 8_000_00,
      runwayNowCents: 65_000_00,
    });

    expect(shape.weekStart).toBe('2026-06-08T00:00:00.000Z');
    expect(shape.currency).toBe('USD');
    expect(shape.kpis.map((k) => k.label)).toEqual(['Money in', 'Money out', 'Runway']);
    expect(shape.kpis.at(0)?.value).toBe('$18,420.00');
    expect(shape.kpis.at(1)?.value).toBe('$7,910.00');
    expect(shape.kpis.at(2)?.value).toMatch(/^\d+\.\d{1}w$/);
    // top-3 at-risk, with PAID filtered out, sorted by dueAt asc
    expect(shape.atRisk.length).toBe(3);
    expect(shape.atRisk.map((r) => r.id)).toEqual(['i1', 'i2', 'i3']);
    // Striker due 2026-05-04 vs now 2026-06-08 = 35 days → danger
    expect(shape.atRisk.at(0)?.tone).toBe('danger');
    expect(shape.atRisk.at(0)?.ageDays).toBe(35);
  });
});
