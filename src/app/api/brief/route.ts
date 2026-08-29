// @polsia:user-owned — Monday weekly cash-brief endpoint. SECURE per-user shape:
// `requireAuth()` + every query scoped by `userId: user.id` (owner-only).
// Returns the brief-shape the client parses via BriefResponse.

import 'server-only';
import { NextResponse } from 'next/server';
import { buildResponse, type InvoiceRow, type TxRow, weekWindow } from '@/lib/business/brief';
import { BriefResponse } from '@/lib/contracts/brief';
import { prisma } from '@/lib/db';
import { requireAuth, type SessionUser } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

const BURN_SAMPLE_WEEKS = 4;

export async function GET(req: Request) {
  let user: SessionUser;
  try {
    user = await requireAuth(req);
  } catch (res) {
    return res as Response;
  }

  try {
    const now = new Date();
    const window = weekWindow(now);
    const burnSince = new Date(window.start.getTime() - BURN_SAMPLE_WEEKS * 7 * 86_400_000);

    const [windowTx, openInvoices, ledgerTx, burnTx] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          userId: user.id,
          occurredAt: { gte: window.start, lt: window.end },
        },
      }),
      prisma.invoice.findMany({
        where: {
          userId: user.id,
          status: { in: ['OPEN', 'OVERDUE'] },
        },
        orderBy: [{ dueAt: 'asc' }, { amountCents: 'desc' }],
        take: 5,
      }),
      // Cumulative net (all rows) — used as `currentCashCents` for runway.
      prisma.transaction.findMany({ where: { userId: user.id } }),
      prisma.transaction.findMany({
        where: { userId: user.id, kind: 'OUTFLOW', occurredAt: { gte: burnSince } },
      }),
    ]);

    const recentOutflowsCents = burnTx.reduce((acc, r) => acc + r.amountCents, 0);
    const currentCashCents = ledgerTx.reduce(
      (acc, r) => acc + (r.kind === 'INFLOW' ? r.amountCents : -r.amountCents),
      0,
    );

    const tx: TxRow[] = windowTx.map((r) => ({
      id: r.id,
      userId: r.userId,
      kind: r.kind as TxRow['kind'],
      amountCents: r.amountCents,
      occurredAt: r.occurredAt,
      weekStart: r.weekStart,
      description: r.description,
    }));

    const invoices: InvoiceRow[] = openInvoices.map((r) => ({
      id: r.id,
      userId: r.userId,
      clientName: r.clientName,
      amountCents: r.amountCents,
      issuedAt: r.issuedAt,
      dueAt: r.dueAt,
      status: r.status as InvoiceRow['status'],
      lastReminderAt: r.lastReminderAt,
      promisedAt: r.promisedAt,
    }));

    const shape = buildResponse({
      now,
      transactions: tx,
      invoices,
      recentOutflowsCents,
      runwayNowCents: currentCashCents,
      weeksOfBurnSample: BURN_SAMPLE_WEEKS,
    });

    // Single source of truth — the route and the client parse the SAME schema.
    const payload = BriefResponse.parse(shape);
    return NextResponse.json(payload, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
