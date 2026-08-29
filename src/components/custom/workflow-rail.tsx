// @polsia:user-owned — the four-step "how it works" rail. Asymmetric on purpose:
// the steps aren't equal columns; the first is wide (the only one the founder
// does), the next three are tighter and dimmer as the agent takes over. Pure
// presentation, no state.

import { cn } from '@/lib/utils';

interface Step {
  num: string;
  title: string;
  body: string;
  /** Higher = more agentic; used to fade steps the founder never touches. */
  agentic: 0 | 1 | 2;
  /** Visual weight — the wide step gets a larger surface. */
  size: 'wide' | 'narrow';
}

const STEPS: readonly Step[] = [
  {
    num: '01',
    title: 'Connect the feeds',
    body: 'A 30-minute call. We link your bank, payment processor, and ledger. No new password for you; we read what your providers already publish.',
    agentic: 0,
    size: 'wide',
  },
  {
    num: '02',
    title: 'Categorize, tuned for services',
    body: 'Logic tuned to retainers, milestones, subcontractor payouts, and SaaS renewals — not a generic expense model.',
    agentic: 2,
    size: 'narrow',
  },
  {
    num: '03',
    title: 'Chase what ages',
    body: 'Tone and frequency scale with age. Friendly on day one, firmer by week three, structured by week six.',
    agentic: 2,
    size: 'narrow',
  },
  {
    num: '04',
    title: 'Deliver the Monday brief',
    body: 'In your inbox before the workweek. One page. Cash position, runway, and the invoices most at risk.',
    agentic: 2,
    size: 'narrow',
  },
];

export function WorkflowRail() {
  return (
    <ol className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-6 md:gap-5">
      {STEPS.map((step, idx) => {
        const wide = step.size === 'wide';
        return (
          <li
            key={step.num}
            className={cn(
              'group relative flex flex-col gap-3 rounded-2xl border border-border bg-card p-6 transition-colors duration-200 ease-out-expo hover:border-primary/40',
              wide ? 'md:col-span-3 md:p-7' : 'md:col-span-1',
              // Asymmetric vertical offset on md+: every other narrow card lifts,
              // making the rail feel like a flight path, not a grid.
              !wide && idx % 2 === 0 ? 'md:mt-4' : '',
            )}
          >
            {/* Numeric tab — brand-tinted only on step 1, the founder's step */}
            <div className="flex items-center justify-between">
              <span
                className={cn(
                  'inline-flex items-center rounded-md px-2 py-0.5 font-mono text-caption font-bold uppercase tracking-[0.08em]',
                  step.agentic === 0
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                Step {step.num}
              </span>
              {step.agentic > 0 && (
                <span className="text-caption font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  Agent
                </span>
              )}
            </div>

            <h3 className="font-display text-h4 leading-snug text-foreground">{step.title}</h3>
            <p className={cn('text-body text-muted-foreground', wide ? 'max-w-md' : 'max-w-xs')}>
              {step.body}
            </p>

            {/* A subtle progress ribbon — a hairline that traces the rail */}
            {!wide && idx < STEPS.length - 1 && (
              <div
                aria-hidden
                className="absolute -right-2.5 top-1/2 hidden h-px w-5 bg-border md:block"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
