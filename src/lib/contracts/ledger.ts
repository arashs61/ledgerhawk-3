// @polsia:user-owned — shared contracts for Ledgerhawk's manual ledger setup.

import { z } from 'zod';

const moneyCents = z.number().int().positive().max(10_000_000_000);

export const LedgerTransaction = z.object({
  id: z.string(),
  kind: z.enum(['INFLOW', 'OUTFLOW']),
  amountCents: moneyCents,
  occurredAt: z.string().datetime(),
  description: z.string().nullable(),
});
export type LedgerTransaction = z.infer<typeof LedgerTransaction>;

export const LedgerInvoice = z.object({
  id: z.string(),
  clientName: z.string(),
  amountCents: moneyCents,
  issuedAt: z.string().datetime(),
  dueAt: z.string().datetime(),
  status: z.enum(['OPEN', 'OVERDUE', 'PAID', 'VOID']),
  lastReminderAt: z.string().datetime().nullable(),
  promisedAt: z.string().datetime().nullable(),
});
export type LedgerInvoice = z.infer<typeof LedgerInvoice>;

export const LedgerResponse = z.object({
  currency: z.literal('USD'),
  transactions: z.array(LedgerTransaction).max(20),
  invoices: z.array(LedgerInvoice).max(20),
});
export type LedgerResponse = z.infer<typeof LedgerResponse>;

const createTransaction = z.object({
  action: z.literal('create-transaction'),
  kind: z.enum(['INFLOW', 'OUTFLOW']),
  amountCents: moneyCents,
  occurredAt: z.string().datetime(),
  description: z.string().trim().max(160).nullable(),
});

const createInvoice = z
  .object({
    action: z.literal('create-invoice'),
    clientName: z.string().trim().min(1).max(120),
    amountCents: moneyCents,
    issuedAt: z.string().datetime(),
    dueAt: z.string().datetime(),
  })
  .refine((value) => new Date(value.dueAt) >= new Date(value.issuedAt), {
    message: 'Due date must be on or after the issue date.',
    path: ['dueAt'],
  });

const updateInvoiceStatus = z.object({
  action: z.literal('update-invoice-status'),
  invoiceId: z.string().min(1),
  status: z.enum(['OPEN', 'OVERDUE', 'PAID', 'VOID']),
});

export const LedgerMutationInput = z.union([createTransaction, createInvoice, updateInvoiceStatus]);
export type LedgerMutationInput = z.infer<typeof LedgerMutationInput>;

export const LedgerMutationResponse = z.object({
  ok: z.literal(true),
  id: z.string(),
  action: z.enum(['create-transaction', 'create-invoice', 'update-invoice-status']),
});
export type LedgerMutationResponse = z.infer<typeof LedgerMutationResponse>;
