// @polsia:user-owned — owner-scoped ledger reads and mutations for the MVP.

import 'server-only';
import { NextResponse } from 'next/server';
import {
  LedgerMutationInput,
  LedgerMutationResponse,
  LedgerResponse,
} from '@/lib/contracts/ledger';
import { prisma } from '@/lib/db';
import { requireAuth, type SessionUser } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';

async function authenticatedUser(req: Request): Promise<SessionUser | Response> {
  try {
    return await requireAuth(req);
  } catch (response) {
    return response as Response;
  }
}

function mutationOriginIsAllowed(req: Request): boolean {
  const origin = req.headers.get('origin');
  return !origin || origin === new URL(req.url).origin;
}

export async function GET(req: Request) {
  const user = await authenticatedUser(req);
  if (user instanceof Response) return user;

  try {
    const [transactions, invoices] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId: user.id },
        orderBy: { occurredAt: 'desc' },
        take: 20,
      }),
      prisma.invoice.findMany({
        where: { userId: user.id },
        orderBy: [{ dueAt: 'asc' }, { issuedAt: 'desc' }],
        take: 20,
      }),
    ]);

    const payload = LedgerResponse.parse({
      currency: 'USD',
      transactions: transactions.map((row) => ({
        id: row.id,
        kind: row.kind,
        amountCents: row.amountCents,
        occurredAt: row.occurredAt.toISOString(),
        description: row.description,
      })),
      invoices: invoices.map((row) => ({
        id: row.id,
        clientName: row.clientName,
        amountCents: row.amountCents,
        issuedAt: row.issuedAt.toISOString(),
        dueAt: row.dueAt.toISOString(),
        status: row.status,
        lastReminderAt: row.lastReminderAt?.toISOString() ?? null,
        promisedAt: row.promisedAt?.toISOString() ?? null,
      })),
    });

    return NextResponse.json(payload, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!mutationOriginIsAllowed(req)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const user = await authenticatedUser(req);
  if (user instanceof Response) return user;

  const raw = await req.json().catch(() => null);
  const parsed = LedgerMutationInput.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ errors: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  try {
    const input = parsed.data;

    if (input.action === 'create-transaction') {
      const occurredAt = new Date(input.occurredAt);
      const day = occurredAt.getUTCDay();
      const daysSinceMonday = (day + 6) % 7;
      const weekStart = new Date(
        Date.UTC(
          occurredAt.getUTCFullYear(),
          occurredAt.getUTCMonth(),
          occurredAt.getUTCDate() - daysSinceMonday,
        ),
      );
      const created = await prisma.transaction.create({
        data: {
          userId: user.id,
          kind: input.kind,
          amountCents: input.amountCents,
          occurredAt,
          weekStart,
          description: input.description,
        },
      });
      const payload = LedgerMutationResponse.parse({
        ok: true,
        id: created.id,
        action: input.action,
      });
      return NextResponse.json(payload, { status: 201 });
    }

    if (input.action === 'create-invoice') {
      const dueAt = new Date(input.dueAt);
      const status = dueAt.getTime() < Date.now() ? 'OVERDUE' : 'OPEN';
      const created = await prisma.invoice.create({
        data: {
          userId: user.id,
          clientName: input.clientName,
          amountCents: input.amountCents,
          issuedAt: new Date(input.issuedAt),
          dueAt,
          status,
        },
      });
      const payload = LedgerMutationResponse.parse({
        ok: true,
        id: created.id,
        action: input.action,
      });
      return NextResponse.json(payload, { status: 201 });
    }

    const updated = await prisma.invoice.updateMany({
      where: { id: input.invoiceId, userId: user.id },
      data: { status: input.status },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }
    const payload = LedgerMutationResponse.parse({
      ok: true,
      id: input.invoiceId,
      action: input.action,
    });
    return NextResponse.json(payload, { status: 200 });
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
