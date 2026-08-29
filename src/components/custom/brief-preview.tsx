// @polsia:user-owned — visual centerpiece of the hero: an inline mock of the
// Monday cash brief, rendered entirely with semantic tokens + Tailwind utilities
// so light/dark flip cleanly. Pure presentational Server Component.

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Tone = 'danger' | 'warn' | 'calm';

const TONE_CLASS: Record<Tone, string> = {
  danger: 'bg-destructive text-destructive-foreground',
  warn: 'bg-primary text-primary-foreground',
  calm: 'bg-muted text-muted-foreground',
};

export function BriefPreview() {
  return (
    <div className="relative">
      {/* "Envelope tab" — a subtle brand-tinted flap to make this read as a delivered email */}
      <div
        aria-hidden
        className="absolute -top-3 right-10 z-10 rounded-t-md border border-border bg-card px-3 py-1 text-caption font-medium text-muted-foreground shadow-sm"
      >
        Inbox · 6:47am Mon
      </div>

      <article
        className={cn(
          'lift relative overflow-hidden rounded-2xl border border-border bg-card shadow-xl',
          'ring-1 ring-foreground/5',
        )}
      >
        {/* Brief header */}
        <header className="flex items-start justify-between gap-4 border-b border-border bg-gradient-to-br from-card to-muted/50 px-6 py-5">
          <div className="flex items-start gap-3">
            <div
              aria-hidden
              className="mt-1 grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-brand"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <title>Brief envelope</title>
                <path d="M3 7l9 6 9-6" />
                <rect x="3" y="5" width="18" height="14" rx="2" />
              </svg>
            </div>
            <div>
              <p className="font-display text-h4 leading-tight text-foreground">
                The Monday brief · Wk 31
              </p>
              <p className="text-small text-muted-foreground">
                Cash position, runway, and what to chase this week.
              </p>
            </div>
          </div>
          <div className="hidden text-right text-caption text-muted-foreground sm:block">
            <p>Ledgerhawk</p>
            <p>Your weekly cash brief</p>
          </div>
        </header>

        {/* KPI strip */}
        <dl className="grid grid-cols-3 divide-x divide-border border-b border-border">
          {[
            { k: 'Money in', v: '$18,420', d: '+12% w/w' },
            { k: 'Money out', v: '$7,910', d: '−4% w/w' },
            { k: 'Runway', v: '8.3w', d: 'Steady' },
          ].map((kpi, i) => (
            <div
              key={kpi.k}
              className={cn('flex flex-col gap-1 px-5 py-4', i === 2 && 'bg-primary/5')}
            >
              <dt className="text-caption font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {kpi.k}
              </dt>
              <dd className="font-display text-h3 leading-none text-foreground">{kpi.v}</dd>
              <dd className="text-caption font-medium text-primary">{kpi.d}</dd>
            </div>
          ))}
        </dl>

        {/* At-risk rows */}
        <div className="px-6 py-5">
          <div className="flex items-center justify-between pb-3">
            <p className="text-caption font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              At-risk invoices
            </p>
            <Badge variant="secondary">3 flagged</Badge>
          </div>
          <ul className="overflow-hidden rounded-lg border border-border">
            {[
              {
                client: 'Striker Studio',
                amount: '$4,200',
                age: '35d',
                tone: 'danger' as Tone,
                note: 'Reminder #4 sent',
              },
              {
                client: 'Northside Co.',
                amount: '$1,850',
                age: '21d',
                tone: 'warn' as Tone,
                note: 'Promised Fri',
              },
              {
                client: 'Lumen Labs',
                amount: '$3,600',
                age: '14d',
                tone: 'calm' as Tone,
                note: 'Nudge #2 sent',
              },
            ].map((row, idx, arr) => (
              <li
                key={row.client}
                className={cn(
                  'flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50',
                  idx < arr.length - 1 && 'border-b border-border',
                )}
              >
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className={cn('h-2 w-2 shrink-0 rounded-full', TONE_CLASS[row.tone])}
                  />
                  <div className="flex flex-col">
                    <span className="text-small font-medium text-foreground">{row.client}</span>
                    <span className="text-caption text-muted-foreground">{row.note}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-small font-semibold text-foreground">
                    {row.amount}
                  </span>
                  <span
                    className={cn(
                      'rounded-md px-2 py-0.5 text-caption font-semibold',
                      TONE_CLASS[row.tone],
                    )}
                  >
                    {row.age}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer summary */}
        <footer className="flex items-center justify-between border-t border-border bg-muted/40 px-6 py-3 text-caption text-muted-foreground">
          <span>Week-on-week: −1.2% revenue, +0.4w runway</span>
          <span className="hidden font-mono sm:inline">ledgerhawk.app</span>
        </footer>
      </article>
    </div>
  );
}
