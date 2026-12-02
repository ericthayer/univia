import { useCallback, useState } from 'react';
import { BillingError, type BillingErrorCode, type BillingInterval, requestBillingSession } from '../services/billing.service';

export const CHECKOUT_NOTICES: Readonly<Record<BillingErrorCode | 'cancelled', string>> = {
  not_on_sale:
    "Monitor isn't on sale yet. It opens to a small group first, and your Free plan keeps working until then.",
  already_subscribed: 'You already have Monitor. Manage your plan in Account Settings.',
  has_free_plan: 'Your free plan already includes Monitor.',
  sign_in_required: 'Sign in to upgrade.',
  account_inactive: "This account can't buy a plan right now.",
  no_billing_account: "Checkout didn't open. Try again in a minute.",
  unavailable: "Checkout didn't open. Try again in a minute.",
  cancelled: "Checkout was cancelled. You weren't charged.",
};

const OPENING = 'Opening Stripe Checkout…';

export interface MonitorCheckout {
  pending: boolean;
  notice: string;
  start: (interval: BillingInterval) => Promise<void>;
}

/** Sends a signed-in account to Stripe Checkout for Monitor, or explains why not. */
export function useMonitorCheckout(initialNotice = ''): MonitorCheckout {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(initialNotice);

  const start = useCallback(async (interval: BillingInterval) => {
    setPending(true);
    // Announced through the card's status region while the request runs.
    setNotice(OPENING);
    try {
      window.location.assign(await requestBillingSession({ action: 'checkout', interval }));
      // Keep the button busy while the browser leaves for Stripe.
    } catch (cause) {
      setNotice(CHECKOUT_NOTICES[cause instanceof BillingError ? cause.code : 'unavailable']);
      setPending(false);
    }
  }, []);

  return { pending, notice, start };
}
