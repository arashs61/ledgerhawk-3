// @polsia:user-owned — UI convenience only; both product APIs enforce access independently.
'use client';
import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import { SubscriptionState, type SubscriptionStateValue } from '@/lib/contracts/subscription';

export function SubscriptionAccess({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SubscriptionStateValue | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    apiFetch('/api/subscription', { schema: SubscriptionState, cache: 'no-store' })
      .then((data) => {
        if (active) setState(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  if (failed || (state?.mode === 'nile' && !state.active))
    return (
      <Alert>
        <AlertTitle>{failed ? 'Could not check access' : 'Nile test access required'}</AlertTitle>
        <AlertDescription className="space-y-4">
          <p>
            {failed
              ? 'Your records have not been changed. Check your account and try again.'
              : 'Complete the test checkout to open your brief on this test deployment.'}
          </p>
          <Button asChild variant="outline">
            <Link href="/subscription">Open subscription</Link>
          </Button>
        </AlertDescription>
      </Alert>
    );
  if (!state) return <output>Checking access…</output>;
  return (
    <>
      {state.mode === 'nile' ? (
        <Alert className="mb-6">
          <AlertTitle>Nile test access</AlertTitle>
          <AlertDescription>
            This is a test deployment. No real subscription has been purchased.
          </AlertDescription>
        </Alert>
      ) : null}
      {children}
    </>
  );
}
