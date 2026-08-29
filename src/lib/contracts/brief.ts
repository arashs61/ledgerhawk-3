// @polsia:user-owned — shared zod contract for the Monday weekly cash brief.
//
// Single source of truth shared by src/app/api/brief/route.ts (reads + validates
// the response before returning) and src/components/custom/brief-panel.tsx
// (parses the fetched body via apiFetch). Client-importable: zod only,
// no server-only imports.
//
// Money is stored as integer cents everywhere; the contract returns cents too.
// Formatting is app-side in the consumer.

import { z } from 'zod';

export const BriefKpi = z.object({
  label: z.enum(['Money in', 'Money out', 'Runway']),
  value: z.string(),
  delta: z.string().nullable(),
});
export type BriefKpi = z.infer<typeof BriefKpi>;

export const BriefAtRiskRow = z.object({
  id: z.string(),
  clientName: z.string(),
  amountCents: z.number().int(),
  ageDays: z.number().int(),
  dueAt: z.string().datetime(),
  tone: z.enum(['danger', 'warn', 'calm']),
  note: z.string(),
});
export type BriefAtRiskRow = z.infer<typeof BriefAtRiskRow>;

export const BriefResponse = z.object({
  weekStart: z.string().datetime(),
  kpis: z.array(BriefKpi).length(3),
  atRisk: z.array(BriefAtRiskRow).max(5),
  currency: z.literal('USD'),
});
export type BriefResponse = z.infer<typeof BriefResponse>;
