// @polsia:user-owned — server page for the signed-in user's Monday cash brief.
// Server Component so it can export `metadata`; renders <BriefPanel/>, a
// 'use client' island that hits GET /api/brief via apiFetch. We redirect to
// /login if no session, but never read Prisma here — that's the route's job.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LedgerWorkspace } from '@/components/custom/ledger-workspace';
import { getSessionUser } from '@/lib/require-auth';
import { siteName } from '@/lib/site';

export const metadata: Metadata = {
  title: `My brief — ${siteName}`,
  description:
    'Your Monday cash brief: money in, money out, runway, and the invoices most at risk.',
  alternates: { canonical: '/brief' },
};

export default async function BriefPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect('/login');
  }

  return (
    <main className="section">
      <div className="container-page flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <p className="text-eyebrow">Member area</p>
          <h1 className="text-h1 font-display text-foreground">My brief</h1>
          <p className="max-w-2xl text-body text-muted-foreground">
            Record cash movements and invoices, then see one page with three cash metrics and the
            receivables most at risk.
          </p>
        </header>
        <LedgerWorkspace />
      </div>
    </main>
  );
}
