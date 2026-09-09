// @polsia:user-owned
import { z } from 'zod';

export const SubscriptionPlanId = z.enum(['monthly', 'quarterly', 'half-year', 'yearly']);
export const SubscriptionPlan = z.object({
  id: SubscriptionPlanId,
  months: z.number().int().positive(),
  dollars: z.number().int().positive(),
  savings: z.number().int().nonnegative(),
});
export const SubscriptionInvoiceView = z.object({
  id: z.string(),
  planId: SubscriptionPlanId,
  amount: z.string().regex(/^\d+\.\d{6}$/),
  network: z.literal('nile'),
  recipient: z.string(),
  token: z.string(),
  status: z.enum(['OPEN', 'EXPIRED', 'PAID']),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  txId: z.string().nullable(),
});
export const SubscriptionState = z.object({
  mode: z.enum(['off', 'nile']),
  plans: z.array(SubscriptionPlan),
  active: z.boolean(),
  expiresAt: z.string().datetime().nullable(),
  invoice: SubscriptionInvoiceView.nullable(),
});
export const CreateSubscriptionInvoice = z.object({ planId: SubscriptionPlanId }).strict();
export const VerifySubscriptionInvoice = z
  .object({
    invoiceId: z.string().min(1).max(100),
    txId: z
      .string()
      .trim()
      .regex(/^[0-9a-fA-F]{64}$/, 'Paste the 64-character transaction hash.')
      .transform((s) => s.toLowerCase()),
  })
  .strict();
export const SubscriptionVerification = z.object({
  status: z.enum(['paid', 'already_paid', 'pending']),
  grantedUntil: z.string().datetime().nullable(),
});
export const SubscriptionError = z.object({ code: z.string(), error: z.string() });
export type SubscriptionStateValue = z.infer<typeof SubscriptionState>;
