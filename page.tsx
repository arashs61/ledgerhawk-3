// @polsia:user-owned — HTML shell; identity and data stay in the API.
import type { Metadata } from 'next';
import { SubscriptionCheckout } from '@/components/custom/subscription-checkout';

export const metadata: Metadata = {
  title: 'Subscription',
  description: 'Prepaid LedgerHawk plans and payment status.',
};
export default function SubscriptionPage() {
  return (
    <main className="section">
      <div className="container-page space-y-6">
        <header className="space-y-2">
          <p className="text-eyebrow">Member area</p>
          <h1 className="text-h1 font-display">Subscription</h1>
          <p className="text-body text-muted-foreground">
            Manage your prepaid plan and check a payment.
          </p>
        </header>
        <SubscriptionCheckout />
      </div>
    </main>
  );
}
