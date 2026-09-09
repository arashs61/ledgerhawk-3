// @polsia:user-owned
'use client';

import { Check, Copy } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiFetch } from '@/lib/api-client';
import {
  SubscriptionError,
  SubscriptionState,
  type SubscriptionStateValue,
  SubscriptionVerification,
  VerifySubscriptionInvoice,
} from '@/lib/contracts/subscription';

function errorText(error: unknown): string {
  const result = SubscriptionError.safeParse(error instanceof Error ? error.cause : null);
  return result.success ? result.data.error : 'Could not load your subscription. Please try again.';
}
function date(value: string) {
  return `${new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(value))} UTC`;
}

export function SubscriptionCheckout() {
  const [state, setState] = useState<SubscriptionStateValue | null>(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [txId, setTxId] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [agreed, setAgreed] = useState(false);
  const reload = useCallback(async () => {
    const result = await apiFetch('/api/subscription', {
      schema: SubscriptionState,
      cache: 'no-store',
    });
    setState(result);
    setLoadError('');
  }, []);
  useEffect(() => {
    void reload().catch((error: unknown) => setLoadError(errorText(error)));
  }, [reload]);

  async function create(planId: string) {
    setBusy(true);
    try {
      const result = await apiFetch('/api/subscription/invoices', {
        method: 'POST',
        headers: { 'X-Ledgerhawk-Billing': '1' },
        body: JSON.stringify({ planId }),
        schema: SubscriptionState,
      });
      setState(result);
      setTxId('');
      setFieldError('');
      setAgreed(false);
      toast.success('Nile test invoice ready. Copy the complete amount before sending.');
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  async function verify(event: React.FormEvent) {
    event.preventDefault();
    const input = VerifySubscriptionInvoice.safeParse({ invoiceId: state?.invoice?.id, txId });
    if (!input.success) {
      setFieldError('Paste the 64-character transaction hash, not a link.');
      return;
    }
    setFieldError('');
    setBusy(true);
    try {
      const result = await apiFetch('/api/subscription/verify', {
        method: 'POST',
        headers: { 'X-Ledgerhawk-Billing': '1' },
        body: JSON.stringify(input.data),
        schema: SubscriptionVerification,
      });
      if (result.status === 'pending')
        toast(
          'Not finalized yet. Keep this invoice and try Verify again later. Do not send again.',
        );
      else toast.success('Nile test access is active. No real subscription was purchased.');
      await reload();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Copied exactly.');
    } catch {
      toast.error('Could not copy. Select and copy the full value manually.');
    }
  }

  if (loadError)
    return (
      <Alert variant="destructive">
        <AlertTitle>Subscription unavailable</AlertTitle>
        <AlertDescription className="space-y-4">
          <p>{loadError}</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void reload().catch((error: unknown) => setLoadError(errorText(error)))
              }
            >
              Try again
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    );
  if (!state) return <output>Loading your subscription…</output>;
  const invoice = state.invoice;
  return (
    <div className="space-y-6">
      <Alert>
        <AlertTitle>
          {state.mode === 'nile' ? 'Nile test mode — no real money' : 'Checkout is not open yet'}
        </AlertTitle>
        <AlertDescription>
          {state.mode === 'nile'
            ? 'Use only Nile test USDT. This test cannot activate a production subscription. Never send Mainnet USDT or TRX.'
            : 'These are the planned prepaid prices. Do not send funds. Real-money payments are disabled.'}
        </AlertDescription>
      </Alert>
      {state.active && state.expiresAt ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
            <p className="flex items-center gap-2">
              <Check aria-hidden className="size-5" /> Test access until {date(state.expiresAt)}
            </p>
            <Button asChild>
              <Link href="/brief">Open my brief</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {state.plans.map((plan) => (
          <Card key={plan.id} className="flex flex-col">
            <CardHeader>
              <CardTitle>
                {plan.months} {plan.months === 1 ? 'month' : 'months'}
              </CardTitle>
              <p className="font-display text-3xl">${plan.dollars}</p>
              <p className="text-sm text-muted-foreground">
                {plan.savings ? `Save $${plan.savings} vs. monthly` : 'Monthly base price'}
              </p>
            </CardHeader>
            <CardContent className="mt-auto space-y-3">
              <p className="text-sm">Prepaid. No automatic renewal.</p>
              <Button
                className="w-full"
                disabled={busy || state.mode !== 'nile' || invoice?.status === 'OPEN'}
                onClick={() => void create(plan.id)}
              >
                {state.mode === 'nile' ? 'Create test invoice' : 'Not available yet'}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Includes manual cash and invoice tracking and an on-demand weekly cash brief. Bank
        connections, automatic email and reminders are not included. In the test, a small matching
        fraction is added; the complete payable amount appears on your invoice.
      </p>
      {invoice ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Nile test invoice</CardTitle>
              <Badge variant="outline">{invoice.status}</Badge>
            </div>
            <p className="break-all text-sm text-muted-foreground">Invoice {invoice.id}</p>
          </CardHeader>
          <CardContent className="space-y-6">
            {invoice.status === 'PAID' ? (
              <p>Payment verified for this account. Keep your transaction hash for your records.</p>
            ) : (
              <>
                {invoice.status === 'EXPIRED' ? (
                  <Alert variant="destructive">
                    <AlertTitle>Payment window closed</AlertTitle>
                    <AlertDescription>
                      Do not send to this invoice. If you already paid before the deadline, paste
                      that transaction hash below. On-time transfers can be checked for 24 hours
                      after the deadline.
                    </AlertDescription>
                  </Alert>
                ) : null}
                <div className="rounded-lg border-2 border-primary bg-muted p-5">
                  <p className="text-sm font-semibold">Exact amount · Nile test USDT (TRC20)</p>
                  <p className="my-2 break-all font-mono text-3xl font-semibold">
                    {invoice.amount} USDT
                  </p>
                  <Button
                    variant="outline"
                    disabled={invoice.status !== 'OPEN'}
                    onClick={() => void copy(invoice.amount)}
                  >
                    <Copy aria-hidden className="mr-2 size-4" />
                    Copy full amount
                  </Button>
                  <p className="mt-3">
                    Keep all six decimal places. Do not round up or down. Network fees are separate.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="subscription-recipient">Receiving wallet · Nile only</Label>
                  <Input
                    id="subscription-recipient"
                    value={invoice.recipient}
                    readOnly
                    className="font-mono"
                  />
                  <Button
                    variant="outline"
                    disabled={invoice.status !== 'OPEN'}
                    onClick={() => void copy(invoice.recipient)}
                  >
                    Copy receiving address
                  </Button>
                </div>
                <p>
                  Send before: <time dateTime={invoice.expiresAt}>{date(invoice.expiresAt)}</time>
                </p>
                <details className="rounded-lg border p-4">
                  <summary className="cursor-pointer font-medium">
                    Verify the test token contract
                  </summary>
                  <p className="mt-3 break-all font-mono text-sm">{invoice.token}</p>
                  <p className="mt-2 text-sm">
                    A token named USDT on another network or contract will not be accepted.
                  </p>
                </details>
                <form onSubmit={verify} className="space-y-4">
                  <p>
                    Create an invoice first, send once from your wallet, then verify that transfer.
                    Creating an invoice or pressing Verify does not send tokens.
                  </p>
                  <div className="space-y-2">
                    <Label htmlFor="subscription-tx">Transaction hash</Label>
                    <Input
                      id="subscription-tx"
                      value={txId}
                      onChange={(event) => {
                        setTxId(event.target.value);
                        setFieldError('');
                      }}
                      maxLength={64}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="64-character hash from your wallet"
                      aria-invalid={!!fieldError}
                      aria-describedby={fieldError ? 'subscription-tx-error' : undefined}
                    />
                    <p id="subscription-tx-error" className="text-sm text-destructive">
                      {fieldError}
                    </p>
                  </div>
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id="subscription-confirm"
                      className="mt-1"
                      checked={agreed}
                      onCheckedChange={(checked) => setAgreed(checked === true)}
                    />
                    <Label htmlFor="subscription-confirm" className="text-sm leading-relaxed">
                      I am checking a transfer already sent on Nile. I understand this is not a real
                      subscription purchase.
                    </Label>
                  </div>
                  <Button type="submit" disabled={busy || !agreed}>
                    {busy ? 'Checking…' : 'Verify test payment'}
                  </Button>
                </form>
              </>
            )}
            {invoice.txId ? (
              <p className="break-all font-mono text-sm">Transaction: {invoice.txId}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
