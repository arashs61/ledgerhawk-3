// @polsia:user-owned — Ledgerhawk landing page. Built around a single grounded
// idea: the product IS the Monday brief, so the hero shows an actual brief rather
// than a stock illustration. Server Component so it can export `metadata`; the
// FAQ child is the only 'use client' piece.

import type { Metadata } from 'next';
import Link from 'next/link';
import { BriefPreview } from '@/components/custom/brief-preview';
import { type FaqItem, FaqList } from '@/components/custom/faq-list';
import { WorkflowRail } from '@/components/custom/workflow-rail';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { siteDescription, siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: { absolute: siteName },
  description: siteDescription,
  alternates: { canonical: '/' },
};

const FAQS: readonly FaqItem[] = [
  {
    id: 'who-its-for',
    question: 'Who is Ledgerhawk built for?',
    answer:
      'Service businesses between one and twenty people — agencies, consultancies, contractors, freelancers — who do real project or retainer work but don’t have a controller. If you invoice five to fifty clients a month and live with a spreadsheet for your books, you’re exactly the right shape.',
  },
  {
    id: 'replace-bookkeeper',
    question: 'Does Ledgerhawk replace my bookkeeper or accountant?',
    answer:
      'No — and we don’t try to. Ledgerhawk is the always-on layer underneath: it keeps the books tidy in real time, chases what’s overdue, and lands a clean weekly brief in your inbox. Your bookkeeper or accountant still does the month- and year-end work, on a far better set of books than they get today.',
  },
  {
    id: 'stack',
    question: 'Does it work alongside QuickBooks, Xero, or FreshBooks?',
    answer:
      'Yes. Ledgerhawk is designed to sit on top of an existing accounting stack, not against it. Connect your bank and payment-processor feeds, and Ledgerhawk keeps your books reconciled and your ledger categorized according to how service businesses actually earn and spend — retainers, milestones, subcontractor payouts, software subs.',
  },
  {
    id: 'reminders',
    question: 'How do the reminders work — won’t clients get spammed?',
    answer:
      'Tone and frequency scale with how old the invoice is. The first nudge is friendly and goes out a couple of days after the due date. The next is firmer. Then more frequent. Then firmer still. Nothing public, nothing aggressive on day one — but a 60-day-old invoice gets treated very differently from a 5-day-old one.',
  },
  {
    id: 'monday',
    question: 'When does the Monday brief arrive, and what’s in it?',
    answer:
      'In your inbox before you start the workweek — typically between 6:30 and 7:00 AM local. One page. A cash-position strip with money in, money out, and runway. A short list of the invoices most at risk of going stale. And a clean week-on-week view of what changed. No dashboards to log into.',
  },
  {
    id: 'data',
    question: 'Where does my financial data live?',
    answer:
      'Your bank and processor connections stay with the providers you already trust. Ledgerhawk reads what they publish, not your credentials. We never resell or share anything — your books are yours.',
  },
];

export default function HomePage() {
  return (
    <main>
      {/* ───────── HERO ───────── */}
      <section className="section-lg relative overflow-hidden">
        {/* Decorative grid wash, built from semantic tokens — flips with the theme */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_70%_20%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_70%)]"
        />
        <div className="container-page grid gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          {/* Left — copy */}
          <div className="flex flex-col justify-center">
            <div className="flex items-center gap-3">
              <Badge variant="secondary" className="font-display tracking-wide">
                AI bookkeeping · always on
              </Badge>
              <span className="hidden text-caption font-medium text-muted-foreground md:inline">
                v1 · invite-only
              </span>
            </div>
            <h1 className="mt-6 text-display text-foreground">
              Start every Monday <span className="text-primary">knowing exactly</span> where you
              stand.
            </h1>
            <p className="mt-6 max-w-xl text-body-lg text-muted-foreground">
              Ledgerhawk watches your books around the clock, chases slow-paying clients with
              reminders that get firmer with age, and drops a one-page cash brief on your desk
              before the workweek starts.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="shadow-brand">
                <Link href="/signup">Create a free account</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/#brief">See this week&apos;s sample</Link>
              </Button>
              <Button asChild variant="ghost" size="lg">
                <Link href="/brief">See my brief</Link>
              </Button>
            </div>
            <p className="mt-6 text-small text-muted-foreground">
              No credit card. No platform migration. A 30-minute conversation, then a one-week pilot
              with your real books.
            </p>
          </div>

          {/* Right — the brief itself. SVG mock, semantic tokens, in both themes. */}
          <div className="relative">
            <div
              aria-hidden
              className="absolute -left-6 top-8 hidden h-24 w-24 rounded-full bg-primary/20 blur-2xl lg:block"
            />
            <BriefPreview />
          </div>
        </div>
      </section>

      {/* ───────── COMPATIBILITY STRIP  (companion, not replacement)  ───────── */}
      <section className="border-y border-border bg-muted/40">
        <div className="container-page flex flex-col items-center gap-4 py-6 md:flex-row md:justify-between">
          <p className="text-small font-medium text-muted-foreground">
            Sits alongside your existing stack —
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 text-small text-foreground/80">
            <span className="rounded-md border border-border bg-card px-3 py-1 font-medium">
              QuickBooks
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="rounded-md border border-border bg-card px-3 py-1 font-medium">
              Xero
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="rounded-md border border-border bg-card px-3 py-1 font-medium">
              FreshBooks
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="rounded-md border border-border bg-card px-3 py-1 font-medium">
              Plaid-fed banks
            </span>
          </div>
          <p className="text-small text-muted-foreground">not a replacement.</p>
        </div>
      </section>

      {/* ───────── THE MONDAY BRIEF, IN DETAIL ───────── */}
      <section id="brief" className="section">
        <div className="container-page">
          <div className="flex flex-col gap-4">
            <p className="text-eyebrow">The deliverable</p>
            <h2 className="text-h2 font-display text-foreground">
              The brief, on your desk before the workweek begins.
            </h2>
            <p className="max-w-2xl text-body-lg text-muted-foreground">
              One page. Three cash metrics. Three invoices most at risk. A clean week-on-week view.
              No dashboards, no logins, no clicking — the same shape every Monday, so the business
              of reading it stays automatic.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                kpi: 'Money in',
                value: '$18,420',
                delta: '+12% w/w',
                note: 'Two retainers landed early; one milestone closed.',
              },
              {
                kpi: 'Money out',
                value: '$7,910',
                delta: '-4% w/w',
                note: 'Subcontractor payouts and SaaS renewals, on schedule.',
              },
              {
                kpi: 'Runway',
                value: '8.3 weeks',
                delta: 'Steady',
                note: 'At current burn, ignoring receivables in flight.',
              },
            ].map((card) => (
              <Card key={card.kpi} className="lift">
                <CardContent className="flex flex-col gap-3 p-6">
                  <div className="flex items-center justify-between">
                    <p className="text-caption font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      {card.kpi}
                    </p>
                    <Badge variant="outline" className="font-mono text-caption">
                      {card.delta}
                    </Badge>
                  </div>
                  <p className="font-display text-h3 text-foreground">{card.value}</p>
                  <p className="text-small text-muted-foreground">{card.note}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* At-risk list — the most actionable row of the whole brief */}
          <Card className="mt-6 overflow-hidden">
            <CardContent className="p-0">
              <div className="flex items-center justify-between border-b border-border px-6 py-4">
                <p className="font-display text-h4 text-foreground">At-risk invoices this week</p>
                <Badge variant="secondary">3 flagged</Badge>
              </div>
              <ul className="divide-y divide-border">
                {[
                  {
                    client: 'Striker Studio',
                    amount: '$4,200',
                    age: '35 days',
                    tone: 'destructive' as const,
                    note: 'Follow-up #4 sent Thursday 09:14.',
                  },
                  {
                    client: 'Northside Co.',
                    amount: '$1,850',
                    age: '21 days',
                    tone: 'default' as const,
                    note: 'Promised payment Friday — will flag again Monday.',
                  },
                  {
                    client: 'Lumen Labs',
                    amount: '$3,600',
                    age: '14 days',
                    tone: 'secondary' as const,
                    note: 'Friendly nudge #2 sent Wednesday.',
                  },
                ].map((row) => (
                  <li
                    key={row.client}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 transition-colors hover:bg-muted/50"
                  >
                    <div className="flex flex-col">
                      <p className="font-medium text-foreground">{row.client}</p>
                      <p className="text-small text-muted-foreground">{row.note}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-body font-semibold text-foreground">
                        {row.amount}
                      </span>
                      <Badge variant={row.tone}>{row.age}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ───────── HOW IT WORKS  (asymmetric rail) ───────── */}
      <section id="how" className="section bg-muted/30">
        <div className="container-page">
          <div className="grid items-end gap-6 md:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="text-eyebrow">How it works</p>
              <h2 className="mt-3 text-h2 font-display text-foreground">
                Four steps. The setup is the only part that&apos;s yours.
              </h2>
            </div>
            <p className="text-body-lg text-muted-foreground md:justify-self-end md:text-right">
              Tell Ledgerhawk where your numbers live. Everything after that is the agent&apos;s job
              — quietly, on a schedule that fits the rhythm of a service business.
            </p>
          </div>

          <WorkflowRail />
        </div>
      </section>

      {/* ───────── WHY LEDGERHAWK  (the problem we replace) ───────── */}
      <section id="why" className="section">
        <div className="container-page">
          <div className="flex flex-col gap-3">
            <p className="text-eyebrow">Why Ledgerhawk</p>
            <h2 className="text-h2 font-display text-foreground">
              Replaces a patchwork that&apos;s costing you cash.
            </h2>
            <p className="max-w-2xl text-body-lg text-muted-foreground">
              Most service businesses stitch together a part-time bookkeeper, a spreadsheet, and a
              trail of forgotten invoice follow-ups. Ledgerhawk is the vigilant layer underneath —
              the part that never goes on holiday, never falls behind, and never lets a receivable
              slip quietly.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {/* Before column */}
            <Card className="border-dashed">
              <CardContent className="flex flex-col gap-5 p-6">
                <div className="flex items-center justify-between">
                  <p className="font-display text-h4 text-foreground">Before</p>
                  <Badge variant="outline">The patchwork</Badge>
                </div>
                <ul className="flex flex-col gap-3 text-body text-muted-foreground">
                  {[
                    'Bookkeeper catches up mid-month.',
                    'Categorization done in a Sunday-evening frenzy.',
                    'Invoice follow-ups on sticky notes and good intentions.',
                    'Cash position figured out Monday morning, again.',
                    'Retainer slips past due — nobody notices for two weeks.',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-3">
                      <span
                        aria-hidden
                        className="mt-1.5 inline-flex h-2 w-2 shrink-0 rounded-full bg-muted-foreground/60"
                      />
                      <span className="line-through decoration-muted-foreground/40">{line}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {/* After column */}
            <Card className="border-primary/40 shadow-brand">
              <CardContent className="flex flex-col gap-5 p-6">
                <div className="flex items-center justify-between">
                  <p className="font-display text-h4 text-foreground">With Ledgerhawk</p>
                  <Badge>Always on</Badge>
                </div>
                <ul className="flex flex-col gap-3 text-body text-foreground">
                  {[
                    'Bank and processor feeds reconciled continuously.',
                    'Categorization tuned for how service firms actually earn and spend.',
                    'Reminders that grow firmer in tone with age.',
                    'One-page cash brief in your inbox before the workweek.',
                    'At-risk receivables flagged before they go stale.',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-3">
                      <svg
                        aria-hidden
                        viewBox="0 0 24 24"
                        className="mt-0.5 h-5 w-5 shrink-0 text-primary"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <title>Checked</title>
                        <path d="M5 12.5l4.5 4.5L19 7" />
                      </svg>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* ───────── FAQ ───────── */}
      <section id="faq" className="section bg-muted/30">
        <div className="container-page grid gap-10 md:grid-cols-[1fr_1.6fr] md:gap-16">
          <div className="flex flex-col gap-3">
            <p className="text-eyebrow">FAQ</p>
            <h2 className="text-h2 font-display text-foreground">
              The questions every founder asks before signing up.
            </h2>
            <p className="text-body-lg text-muted-foreground">
              Ready to see your own numbers? Create an account and add your first cash entry or
              invoice in a few minutes.
            </p>
          </div>
          <div>
            <FaqList items={FAQS} />
          </div>
        </div>
      </section>

      {/* ───────── FINAL CTA ───────── */}
      <section className="section">
        <div className="container-page">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-card">
            <div
              aria-hidden
              className="absolute inset-0 -z-0 bg-[radial-gradient(45%_80%_at_85%_10%,color-mix(in_oklab,var(--primary)_22%,transparent),transparent_60%)]"
            />
            <div className="relative grid gap-8 p-8 md:grid-cols-[1.4fr_1fr] md:items-center md:p-12">
              <div>
                <h2 className="text-h2 font-display text-foreground">
                  Stop bleeding cash to slow-paying clients.
                </h2>
                <p className="mt-4 max-w-xl text-body-lg text-muted-foreground">
                  Book a 30-minute walkthrough. If Ledgerhawk isn&apos;t a fit for the shape of your
                  business, we&apos;ll tell you that on the call — gracefully, and without trying to
                  make one fit.
                </p>
                <p className="mt-3 text-small text-muted-foreground">
                  Start with manual cash entries and invoices. No credit card required.
                </p>
              </div>
              <div className="flex flex-col items-start gap-3 md:items-end">
                <Button asChild size="lg" className="shadow-brand">
                  <Link href="/signup">Create a free account →</Link>
                </Button>
                <Separator className="my-2 hidden md:block" />
                <p className="text-caption text-muted-foreground md:text-right">
                  Invite-only · 30-minute intro · 1-week pilot with your real books
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
