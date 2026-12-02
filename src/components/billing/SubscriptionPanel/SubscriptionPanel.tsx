import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import Icon from '../../ui/Icon';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import type { CheckoutConfirmation } from '../../../hooks/useMySubscription';
import { BillingError, requestBillingSession, type SubscriptionSummary } from '../../../services/billing.service';
import { describeSubscription } from './describeSubscription';

const CONFIRMATION_COPY: Record<Exclude<CheckoutConfirmation, 'idle'>, { severity: 'info' | 'success' | 'warning'; text: string }> = {
  confirming: { severity: 'info', text: 'Confirming your payment with Stripe…' },
  confirmed: { severity: 'success', text: 'Monitor is on. Thanks for subscribing.' },
  delayed: {
    severity: 'warning',
    text: "Your payment went through, but Monitor isn't showing on your account yet. Refresh this page in a minute.",
  },
};

const PORTAL_ERROR = "Billing didn't open. Try again in a minute.";

interface SubscriptionPanelProps {
  subscription: SubscriptionSummary | null;
  confirmation: CheckoutConfirmation;
}

/** Plan card add-on: Checkout confirmation, subscription status and the Portal link. */
export function SubscriptionPanel({ subscription, confirmation }: SubscriptionPanelProps) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!subscription && confirmation === 'idle') return null;

  const openPortal = async () => {
    setOpening(true);
    setError(null);
    try {
      window.location.assign(await requestBillingSession({ action: 'portal' }));
    } catch (cause) {
      setError(cause instanceof BillingError && cause.code === 'sign_in_required' ? 'Sign in again to manage billing.' : PORTAL_ERROR);
      setOpening(false);
    }
  };

  const copy = confirmation === 'idle' ? null : CONFIRMATION_COPY[confirmation];

  return (
    <Box sx={{ mt: 3, display: 'grid', gap: 2 }}>
      {copy && (
        <Alert severity={copy.severity} role="status" sx={{ borderRadius: 3 }}>
          {copy.text}
        </Alert>
      )}

      {subscription && (
        <>
          <Typography
            variant="body2"
            color={subscription.status === 'past_due' ? 'error' : 'text.secondary'}
          >
            {describeSubscription(subscription)}
          </Typography>
          <Box>
            <ArrowButton
              variant="outlined"
              onClick={openPortal}
              disabled={opening}
              startIcon={<Icon name="credit_card" />}
            >
              {opening ? 'Opening billing…' : 'Manage billing'}
            </ArrowButton>
          </Box>
          <Typography role="alert" variant="body2" color="error" sx={{ '&:empty': { display: 'none' } }}>
            {error ?? ''}
          </Typography>
        </>
      )}
    </Box>
  );
}
