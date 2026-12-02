import type { SubscriptionSummary } from '../../../services/billing.service';

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** One line on where the subscription stands. */
export function describeSubscription(subscription: SubscriptionSummary): string {
  const periodEnd = formatDate(subscription.currentPeriodEnd);
  const cadence = subscription.billingInterval === 'month' ? 'monthly' : 'yearly';

  switch (subscription.status) {
    case 'active':
    case 'trialing':
      if (subscription.cancelAtPeriodEnd) {
        return periodEnd ? `Cancelled. Monitor stays on until ${periodEnd}.` : 'Cancelled. Monitor stays on until the end of this period.';
      }
      return periodEnd ? `Billed ${cadence}. Renews ${periodEnd}.` : `Billed ${cadence}.`;
    case 'past_due':
      return "Your last payment didn't go through. Update your card to keep Monitor.";
    default: {
      const ended = formatDate(subscription.endedAt);
      return ended ? `Your Monitor subscription ended ${ended}.` : 'Your Monitor subscription has ended.';
    }
  }
}
