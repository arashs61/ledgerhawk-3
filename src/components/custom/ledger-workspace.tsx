// @polsia:user-owned — signed-in workspace for adding financial records and
// refreshing the Monday brief without leaving the page.

'use client';

import { ArrowDownLeft, ArrowUpRight, CheckCircle2, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BriefPanel } from '@/components/custom/brief-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiFetch } from '@/lib/api-client';
import {
  type LedgerMutationInput,
  LedgerMutationResponse,
  LedgerResponse,
  type LedgerResponse as LedgerResponseT,
} from '@/lib/contracts/ledger';

type WorkspaceTab = 'brief' | 'cash' | 'invoice' | 'activity';

function dateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function inputDateToIso(value: string): string {
  return new Date(`${value}T12:00:00.000Z`).toISOString();
}

function dollarsToCents(value: string): number | null {
  const dollars = Number(value);
  if (!Number.isFinite(dollars) || dollars <= 0) return null;
  return Math.round(dollars * 100);
}

function formatUsd(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function LedgerWorkspace() {
  const [tab, setTab] = useState<WorkspaceTab>('brief');
  const [refreshKey, setRefreshKey] = useState(0);
  const [ledger, setLedger] = useState<LedgerResponseT | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingLedger(true);
    apiFetch(`/api/ledger?refresh=${refreshKey}`, { schema: LedgerResponse })
      .then((data) => {
        if (active) setLedger(data);
      })
      .catch(() => {
        if (active) toast.error('Could not load your recent activity.');
      })
      .finally(() => {
        if (active) setLoadingLedger(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  async function mutate(input: LedgerMutationInput, successMessage: string): Promise<boolean> {
    try {
      await apiFetch('/api/ledger', {
        method: 'POST',
        body: JSON.stringify(input),
        schema: LedgerMutationResponse,
      });
      toast.success(successMessage);
      setRefreshKey((value) => value + 1);
      return true;
    } catch {
      toast.error('Could not save that change. Check the details and try again.');
      return false;
    }
  }

  return (
    <Tabs value={tab} onValueChange={(value) => setTab(value as WorkspaceTab)}>
      <TabsList className="grid h-auto w-full grid-cols-2 gap-1 p-1 sm:w-auto sm:grid-cols-4">
        <TabsTrigger value="brief">Monday brief</TabsTrigger>
        <TabsTrigger value="cash">Add cash</TabsTrigger>
        <TabsTrigger value="invoice">Add invoice</TabsTrigger>
        <TabsTrigger value="activity">Activity</TabsTrigger>
      </TabsList>

      <TabsContent value="brief" className="mt-6">
        <BriefPanel refreshKey={refreshKey} onAddData={() => setTab('cash')} />
      </TabsContent>

      <TabsContent value="cash" className="mt-6">
        <CashEntryForm
          onCreate={async (input) => {
            const saved = await mutate(input, 'Cash movement added to this week’s brief.');
            if (saved) setTab('brief');
            return saved;
          }}
        />
      </TabsContent>

      <TabsContent value="invoice" className="mt-6">
        <InvoiceEntryForm
          onCreate={async (input) => {
            const saved = await mutate(input, 'Invoice added and risk status calculated.');
            if (saved) setTab('brief');
            return saved;
          }}
        />
      </TabsContent>

      <TabsContent value="activity" className="mt-6">
        <ActivityPanel
          ledger={ledger}
          loading={loadingLedger}
          onMarkPaid={(invoiceId) =>
            mutate(
              { action: 'update-invoice-status', invoiceId, status: 'PAID' },
              'Invoice marked as paid.',
            )
          }
        />
      </TabsContent>
    </Tabs>
  );
}

function CashEntryForm({
  onCreate,
}: {
  onCreate: (
    input: Extract<LedgerMutationInput, { action: 'create-transaction' }>,
  ) => Promise<boolean>;
}) {
  const [kind, setKind] = useState<'INFLOW' | 'OUTFLOW'>('INFLOW');
  const [amount, setAmount] = useState('');
  const [occurredAt, setOccurredAt] = useState(dateInputValue(new Date()));
  const [description, setDescription] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = dollarsToCents(amount);
    if (!amountCents || !occurredAt) {
      setError('Enter a positive USD amount and a transaction date.');
      return;
    }
    setError(null);
    setPending(true);
    const saved = await onCreate({
      action: 'create-transaction',
      kind,
      amountCents,
      occurredAt: inputDateToIso(occurredAt),
      description: description.trim() || null,
    });
    setPending(false);
    if (saved) {
      setAmount('');
      setDescription('');
    }
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardTitle className="font-display text-h3">Add a cash movement</CardTitle>
        <p className="text-small text-muted-foreground">
          Record money entering or leaving the business. Ledgerhawk places it in the correct Monday
          reporting window automatically.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-5" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="cash-kind">Movement</Label>
              <Select value={kind} onValueChange={(value) => setKind(value as typeof kind)}>
                <SelectTrigger id="cash-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INFLOW">Money in</SelectItem>
                  <SelectItem value="OUTFLOW">Money out</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cash-amount">Amount (USD)</Label>
              <Input
                id="cash-amount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                placeholder="2500.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="cash-date">Date</Label>
              <Input
                id="cash-date"
                type="date"
                value={occurredAt}
                onChange={(event) => setOccurredAt(event.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cash-description">Description</Label>
              <Input
                id="cash-description"
                placeholder="Retainer, payroll, software…"
                maxLength={160}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
          </div>
          {error ? <p className="text-small font-medium text-destructive">{error}</p> : null}
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {pending ? 'Saving…' : 'Add to ledger'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function InvoiceEntryForm({
  onCreate,
}: {
  onCreate: (input: Extract<LedgerMutationInput, { action: 'create-invoice' }>) => Promise<boolean>;
}) {
  const today = new Date();
  const defaultDue = new Date(today);
  defaultDue.setDate(defaultDue.getDate() + 30);
  const [clientName, setClientName] = useState('');
  const [amount, setAmount] = useState('');
  const [issuedAt, setIssuedAt] = useState(dateInputValue(today));
  const [dueAt, setDueAt] = useState(dateInputValue(defaultDue));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountCents = dollarsToCents(amount);
    if (!clientName.trim() || !amountCents || !issuedAt || !dueAt) {
      setError('Enter the client, a positive USD amount, and both invoice dates.');
      return;
    }
    if (dueAt < issuedAt) {
      setError('Due date must be on or after the issue date.');
      return;
    }
    setError(null);
    setPending(true);
    const saved = await onCreate({
      action: 'create-invoice',
      clientName: clientName.trim(),
      amountCents,
      issuedAt: inputDateToIso(issuedAt),
      dueAt: inputDateToIso(dueAt),
    });
    setPending(false);
    if (saved) {
      setClientName('');
      setAmount('');
    }
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardTitle className="font-display text-h3">Add an invoice</CardTitle>
        <p className="text-small text-muted-foreground">
          Ledgerhawk calculates its age and risk tone from the due date, then surfaces it in the
          Monday brief when it needs attention.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-5" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="invoice-client">Client name</Label>
            <Input
              id="invoice-client"
              placeholder="Northside Co."
              maxLength={120}
              value={clientName}
              onChange={(event) => setClientName(event.target.value)}
              required
            />
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="invoice-amount">Amount (USD)</Label>
              <Input
                id="invoice-amount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                placeholder="4200.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="invoice-issued">Issued</Label>
              <Input
                id="invoice-issued"
                type="date"
                value={issuedAt}
                onChange={(event) => setIssuedAt(event.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="invoice-due">Due</Label>
              <Input
                id="invoice-due"
                type="date"
                value={dueAt}
                onChange={(event) => setDueAt(event.target.value)}
                required
              />
            </div>
          </div>
          {error ? <p className="text-small font-medium text-destructive">{error}</p> : null}
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {pending ? 'Saving…' : 'Add invoice'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function ActivityPanel({
  ledger,
  loading,
  onMarkPaid,
}: {
  ledger: LedgerResponseT | null;
  loading: boolean;
  onMarkPaid: (invoiceId: string) => Promise<boolean>;
}) {
  if (loading || !ledger) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display text-h4">
            <ArrowDownLeft className="size-5 text-primary" aria-hidden />
            Recent cash movements
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {ledger.transactions.length === 0 ? (
            <EmptyActivity
              icon={<ArrowUpRight className="size-5" />}
              text="No cash movements yet."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Description</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledger.transactions.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {row.kind === 'INFLOW' ? (
                          <ArrowDownLeft className="size-4 text-primary" aria-hidden />
                        ) : (
                          <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden />
                        )}
                        <span>
                          {row.description || (row.kind === 'INFLOW' ? 'Money in' : 'Money out')}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(row.occurredAt)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {row.kind === 'OUTFLOW' ? '−' : '+'}
                      {formatUsd(row.amountCents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display text-h4">
            <FileText className="size-5 text-primary" aria-hidden />
            Invoices
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {ledger.invoices.length === 0 ? (
            <EmptyActivity icon={<FileText className="size-5" />} text="No invoices yet." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Client</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledger.invoices.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{row.clientName}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(row.dueAt)}</TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {formatUsd(row.amountCents)}
                    </TableCell>
                    <TableCell className="text-right">
                      {row.status === 'PAID' ? (
                        <Badge variant="secondary" className="gap-1">
                          <CheckCircle2 className="size-3" aria-hidden /> Paid
                        </Badge>
                      ) : row.status === 'VOID' ? (
                        <Badge variant="outline">Void</Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant={row.status === 'OVERDUE' ? 'default' : 'outline'}
                          onClick={() => void onMarkPaid(row.id)}
                        >
                          Mark paid
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function EmptyActivity({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-3 px-6 py-10 text-small text-muted-foreground">
      <span className="rounded-md bg-muted p-2" aria-hidden>
        {icon}
      </span>
      {text}
    </div>
  );
}
