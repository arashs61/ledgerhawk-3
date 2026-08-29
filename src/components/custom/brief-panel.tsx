// @polsia:user-owned — client island for src/app/(dashboard)/brief/page.tsx.
// Loads the signed-in user's Monday cash brief via apiFetch, composes it
// from the same shadcn primitives the rest of the dashboard uses.
//
// Strict data-plane boundary: this is a 'use client' component, so it MUST NOT
// import @/lib/db / @prisma/client / server-only / next/headers / @/lib/auth.
// All data comes from /api/brief; the parent Server Component does the auth
// gate (redirects if no session).

'use client';

import { useEffect, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { apiFetch } from '@/lib/api-client';
import {
  type BriefAtRiskRow,
  BriefResponse,
  type BriefResponse as BriefResponseT,
} from '@/lib/contracts/brief';
import { cn } from '@/lib/utils';

type Tone = BriefAtRiskRow['tone'];
const TONE_CLASS: Record<Tone, string> = {
  danger: 'bg-destructive text-destructive-foreground',
  warn: 'bg-primary text-primary-foreground',
  calm: 'bg-muted text-muted-foreground',
};

function formatUsd(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return `${sign}$${whole.toLocaleString('en-US')}.${frac.toString().padStart(2, '0')}`;
}

function formatAge(days: number): string {
  if (days <= 0) return 'Today';
  if (days === 1) return '1 day';
  return `${days} days`;
}

function formatWeek(iso: string): string {
  const d = new Date(iso);
  // ISO week number — pin to UTC so the heading matches the snapshot the brief was built for.
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `Wk ${week}`;
}

export function BriefPanel({
  refreshKey = 0,
  onAddData,
}: {
  refreshKey?: number;
  onAddData?: () => void;
}) {
  const [data, setData] = useState<BriefResponseT | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    apiFetch(`/api/brief?refresh=${refreshKey}`, { schema: BriefResponse })
      .then((d) => {
        if (active) setData(d);
      })
      .catch(() => {
        if (active) setError('Could not load your brief.');
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Brief unavailable</AlertTitle>
        <AlertDescription>
          {error}{' '}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              window.location.reload();
            }}
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!data) {
    return <BriefSkeleton />;
  }

  // Empty state — no transactions in the window and nothing at risk. Friendlier
  // than a silent zeros page; nudges the user toward seeding the brief.
  const totals = data.kpis.reduce((acc, k) => {
    if (k.label === 'Money in' || k.label === 'Money out') {
      // strip "$" and "," then parse
      const n = Number(k.value.replace(/[$,]/g, ''));
      return acc + (Number.isFinite(n) ? n : 0);
    }
    return acc;
  }, 0);
  if (totals === 0 && data.atRisk.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-4 p-8">
          <p className="font-display text-h3 text-foreground">Nothing to brief this week.</p>
          <p className="text-body text-muted-foreground">
            Once transactions land in the window and invoices are issued, this page fills in
            automatically. No dashboards to log into — the same shape every Monday.
          </p>
          {onAddData ? (
            <Button type="button" variant="outline" onClick={onAddData}>
              Add your first cash movement
            </Button>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  return (
    <article>
      <Card>
        {/* Header strip */}
        <CardContent className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
          <div>
            <p className="font-display text-h3 text-foreground leading-tight">
              The Monday brief · {formatWeek(data.weekStart)}
            </p>
            <p className="text-small text-muted-foreground">
              Cash position, runway, and what to chase this week.
            </p>
          </div>
          <Badge variant="secondary" className="font-mono">
            {data.currency}
          </Badge>
        </CardContent>

        <Separator />

        {/* KPI strip */}
        <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {data.kpis.map((kpi, i) => (
            <div
              key={kpi.label}
              className={cn('flex flex-col gap-2 px-6 py-6', i === 2 && 'bg-primary/5')}
            >
              <p className="text-caption font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {kpi.label}
              </p>
              <p className="font-display text-h2 leading-none text-foreground">{kpi.value}</p>
              {kpi.delta ? (
                <p className="text-caption font-medium text-primary">{kpi.delta}</p>
              ) : null}
            </div>
          ))}
        </div>

        <Separator />

        {/* At-risk table */}
        <CardContent className="px-0 py-0">
          <div className="flex items-center justify-between px-6 py-4">
            <p className="font-display text-h4 text-foreground">At-risk invoices this week</p>
            <Badge variant="secondary">{data.atRisk.length} flagged</Badge>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Age</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.atRisk.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium text-foreground">{row.clientName}</TableCell>
                  <TableCell className="text-right font-mono font-semibold text-foreground">
                    {formatUsd(row.amountCents)}
                  </TableCell>
                  <TableCell className="text-right">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-md px-2 py-0.5 text-caption font-semibold',
                        TONE_CLASS[row.tone],
                      )}
                    >
                      {formatAge(row.ageDays)}
                    </span>
                  </TableCell>
                  <TableCell className="text-small text-muted-foreground">{row.note}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <p className="mt-4 text-caption text-muted-foreground">
        Generated{' '}
        {new Date(data.weekStart).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })}{' '}
        · Ledgerhawk
      </p>
    </article>
  );
}

function BriefSkeleton() {
  return (
    <article className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-4 px-6 py-6">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72" />
          <Separator className="my-2" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-3 p-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    </article>
  );
}
