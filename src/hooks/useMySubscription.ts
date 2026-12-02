import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMySubscription, subscriptionGrantsAccess, type SubscriptionSummary } from '../services/billing.service';

export const CONFIRM_POLL_MS = 2000;
export const CONFIRM_TIMEOUT_MS = 30000;

/** 'idle': no checkout to confirm. The rest track a return from Stripe Checkout. */
export type CheckoutConfirmation = 'idle' | 'confirming' | 'confirmed' | 'delayed';

interface Options {
  /** True after a return from Checkout: poll until the webhook has granted Monitor. */
  confirmCheckout: boolean;
  /** Runs once when the webhook's grant shows up, e.g. to reload the profile. */
  onConfirmed?: () => void;
}

export interface MySubscription {
  subscription: SubscriptionSummary | null;
  confirmation: CheckoutConfirmation;
}

/**
 * Reads the account's Monitor subscription. After Checkout, Stripe's redirect
 * proves nothing, so it waits for the webhook's row instead of trusting it.
 */
export function useMySubscription(userId: string | null | undefined, { confirmCheckout, onConfirmed }: Options): MySubscription {
  const [subscription, setSubscription] = useState<SubscriptionSummary | null>(null);
  const [confirmation, setConfirmation] = useState<CheckoutConfirmation>(confirmCheckout ? 'confirming' : 'idle');
  const onConfirmedRef = useRef(onConfirmed);
  onConfirmedRef.current = onConfirmed;

  const load = useCallback(async (): Promise<SubscriptionSummary | null> => {
    if (!userId) return null;
    try {
      const next = await fetchMySubscription(userId);
      setSubscription(next);
      return next;
    } catch {
      return null;
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    const check = async () => {
      const next = await load();
      if (cancelled || !confirmCheckout) return;
      if (subscriptionGrantsAccess(next)) {
        setConfirmation('confirmed');
        onConfirmedRef.current?.();
      } else if (Date.now() - startedAt >= CONFIRM_TIMEOUT_MS) {
        setConfirmation('delayed');
      } else {
        timer = setTimeout(check, CONFIRM_POLL_MS);
      }
    };
    void check();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [userId, confirmCheckout, load]);

  return { subscription, confirmation };
}
