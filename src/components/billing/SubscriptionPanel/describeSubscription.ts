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
    case 'incomplete':
      return "Your first payment hasn't gone through yet. Finish it in billing to turn Monitor on.";
    case 'unpaid':
      return 'Monitor is off because payments failed. Update your card in billing to turn it back on.';
    case 'paused':
      return 'Your Monitor subscription is paused.';
    default: {
      const ended = formatDate(subscription.endedAt);
      return ended ? `Your Monitor subscription ended ${ended}.` : 'Your Monitor subscription has ended.';
    }
  }
}
