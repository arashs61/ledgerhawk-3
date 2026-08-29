// @polsia:user-owned — pure aggregation for the Monday weekly cash brief.
//
// No `server-only` import, no Prisma, no DB — operates on plain object rows
// (`TxRow`, `InvoiceRow`). Tested as pure functions; the route handler supplies
// the rows from Prisma and feeds them in. Pure separation lets the unit tests
// pin the runway/ordering formula without standing up a database.

import type { BriefAtRiskRow, BriefKpi } from '@/lib/contracts/brief';

export interface WeekWindow {
  start: Date;
  end: Date; // exclusive
}

export type TxKindValue = 'INFLOW' | 'OUTFLOW';
export type InvoiceStatusValue = 'OPEN' | 'OVERDUE' | 'PAID' | 'VOID';

export interface TxRow {
  id: string;
  userId: string;
  kind: TxKindValue;
  amountCents: number;
  occurredAt: Date;
  weekStart: Date;
  description?: string | null;
}

export interface InvoiceRow {
  id: string;
  userId: string;
  clientName: string;
  amountCents: number;
  issuedAt: Date;
  dueAt: Date;
  status: InvoiceStatusValue;
  lastReminderAt?: Date | null;
  promisedAt?: Date | null;
}

/// Returns the [Mon 00:00 UTC, next Mon 00:00 UTC) window that contains `now`.
/// Both endpoints are computed in UTC so the brief aligns across timezones —
/// the deliverable is a Monday-morning snapshot, not a local-time one.
export function weekWindow(now: Date): WeekWindow {
  const utc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0),
  );
  const day = utc.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const daysSinceMonday = (day + 6) % 7; // Mon→0, Tue→1, …, Sun→6
  const start = new Date(utc.getTime() - daysSinceMonday * 86_400_000);
  const end = new Date(start.getTime() + 7 * 86_400_000);
  return { start, end };
}

/// Sums the INFLOW and OUTFLOW money in the window. Out-of-window rows are
/// ignored; the caller is expected to have supplied pre-filtered rows from
/// Prisma for efficiency, but the bound is enforced here as a safety net.
export function aggregateTransactions(
  rows: ReadonlyArray<TxRow>,
  window: WeekWindow,
): { inflowCents: number; outflowCents: number } {
  let inflowCents = 0;
  let outflowCents = 0;
  for (const row of rows) {
    const t = row.occurredAt.getTime();
    if (t < window.start.getTime() || t >= window.end.getTime()) continue;
    if (row.kind === 'INFLOW') inflowCents += row.amountCents;
    else if (row.kind === 'OUTFLOW') outflowCents += row.amountCents;
  }
  return { inflowCents, outflowCents };
}

const MS_PER_DAY = 86_400_000;

export interface AtRiskRow extends InvoiceRow {
  ageDays: number;
}

/// Returns the top-5 at-risk invoices: only OPEN or OVERDUE, sorted by
/// (dueAt asc, amountCents desc). PAID and VOID are excluded.
export function topAtRisk(invoices: ReadonlyArray<InvoiceRow>, now: Date): AtRiskRow[] {
  return invoices
    .filter((inv) => inv.status === 'OPEN' || inv.status === 'OVERDUE')
    .sort((a, b) => {
      const dueDelta = a.dueAt.getTime() - b.dueAt.getTime();
      if (dueDelta !== 0) return dueDelta;
      return b.amountCents - a.amountCents;
    })
    .slice(0, 5)
    .map((inv) => ({
      ...inv,
      ageDays: Math.max(0, Math.floor((now.getTime() - inv.dueAt.getTime()) / MS_PER_DAY)),
    }));
}

/// Runway in weeks at current burn.
///
/// Formula: `currentCashCents / max(avgWeeklyBurnCents, 1)`.
/// `weeksOfBurnSample` is the number of weeks that `recentOutflowsCents`
/// spans (4 in the default route handler); we divide to get avgWeeklyBurn.
/// Floor at 0 when there is no recent outflow so an empty book shows
/// "0 weeks" rather than a misleadingly huge number.
export function runwayWeeks(
  currentCashCents: number,
  recentOutflowsCents: number,
  weeksOfBurnSample: number,
): number {
  if (recentOutflowsCents <= 0) return 0;
  const sample = weeksOfBurnSample > 0 ? weeksOfBurnSample : 1;
  const weeklyBurn = recentOutflowsCents / sample;
  const divisor = weeklyBurn > 0 ? weeklyBurn : 1;
  return currentCashCents / divisor;
}

export interface BuildBriefArgs {
  now: Date;
  transactions: ReadonlyArray<TxRow>;
  invoices: ReadonlyArray<InvoiceRow>;
  recentOutflowsCents: number;
  runwayNowCents: number;
  weeksOfBurnSample?: number; // default 4
}

export interface BriefShape {
  weekStart: string;
  kpis: BriefKpi[];
  atRisk: BriefAtRiskRow[];
  currency: 'USD';
}

/// Convert integer cents to a USD-style display string, no library. Always
/// renders two decimals and thousands separators so it stays consistent in
/// KPI cells across values.
export function formatUsd(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const wholeStr = whole.toLocaleString('en-US');
  const fracStr = frac.toString().padStart(2, '0');
  return `${sign}$${wholeStr}.${fracStr}`;
}

/// Compute the brief shape (the body the route validates with BriefResponse.parse).
export function buildResponse(args: BuildBriefArgs): BriefShape {
  const window = weekWindow(args.now);
  const { inflowCents, outflowCents } = aggregateTransactions(args.transactions, window);
  const weeks = args.weeksOfBurnSample ?? 4;
  const runway = runwayWeeks(args.runwayNowCents, args.recentOutflowsCents, weeks);

  const kpis: BriefKpi[] = [
    {
      label: 'Money in',
      value: formatUsd(inflowCents),
      delta: null,
    },
    {
      label: 'Money out',
      value: formatUsd(outflowCents),
      delta: null,
    },
    {
      label: 'Runway',
      value: `${runway.toFixed(1)}w`,
      delta: null,
    },
  ];

  const top = topAtRisk(args.invoices, args.now);
  const atRisk: BriefAtRiskRow[] = top.map((inv) => ({
    id: inv.id,
    clientName: inv.clientName,
    amountCents: inv.amountCents,
    ageDays: inv.ageDays,
    dueAt: inv.dueAt.toISOString(),
    tone: toneFor(inv.ageDays),
    note: noteFor(inv),
  }));

  return {
    weekStart: window.start.toISOString(),
    kpis,
    atRisk,
    currency: 'USD',
  };
}

function toneFor(ageDays: number): BriefAtRiskRow['tone'] {
  if (ageDays >= 30) return 'danger';
  if (ageDays >= 14) return 'warn';
  return 'calm';
}

function noteFor(inv: AtRiskRow): string {
  if (inv.status === 'OVERDUE') {
    const age = inv.ageDays;
    return `Reminder sent — ${age} days past due.`;
  }
  if (inv.promisedAt) {
    return `Promised payment logged — will recheck next week.`;
  }
  return `Due ${inv.dueAt.toISOString().slice(0, 10)}.`;
}
