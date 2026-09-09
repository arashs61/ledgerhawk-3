// @polsia:user-owned
import 'server-only';
import { billingFailure, billingInput, billingJson } from '@/lib/business/subscription-http';
import { verifySubscriptionInvoice } from '@/lib/business/subscriptions';
import { SubscriptionVerification, VerifySubscriptionInvoice } from '@/lib/contracts/subscription';
import { requireAuth } from '@/lib/require-auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export async function POST(req: Request) {
  try {
    const user = await requireAuth(req);
    const input = VerifySubscriptionInvoice.safeParse(await billingInput(req));
    if (!input.success)
      return billingJson(
        {
          code: 'INPUT',
          error: 'Enter the invoice ID and 64-character transaction hash.',
          errors: { txId: 'Enter the 64-character transaction hash.' },
        },
        400,
      );
    return billingJson(
      SubscriptionVerification.parse(
        await verifySubscriptionInvoice(user.id, input.data.invoiceId, input.data.txId),
      ),
    );
  } catch (error) {
    return billingFailure(error);
  }
}
