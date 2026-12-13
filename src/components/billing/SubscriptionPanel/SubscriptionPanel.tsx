import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { ROUTE_PATHS } from '../../../config/navigation';
import Icon from '../../ui/Icon';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import type { CheckoutConfirmation } from '../../../hooks/useMySubscription';
import {
  BillingError,
  requestBillingSession,
  subscriptionLapsed,
  type SubscriptionSummary,
} from '../../../services/billing.service';
import { describeSubscription } from './describeSubscription';

const CONFIRMATION_COPY: Record<Exclude<CheckoutConfirmation, 'idle'>, { severity: 'info' | 'success' | 'warning'; text: string }> = {
  confirming: { severity: 'info', text: 'Confirming your payment with Stripe…' },
  confirmed: { severity: 'success', text: 'Monitor is on. Thanks for subscribing.' },
  delayed: {
    severity: 'warning',
    text: "We haven't received Stripe's confirmation yet. If you finished checkout, refresh this page in a minute.",
  },
};

const PORTAL_ERROR = "Billing didn't open. Try again in a minute.";

interface SubscriptionPanelProps {
  subscription: SubscriptionSummary | null;
  confirmation: CheckoutConfirmation;
  loadError?: boolean;
  onRetry?: () => void;
}

/** Plan card add-on: Checkout confirmation, subscription status and the Portal link. */
export function SubscriptionPanel({ subscription, confirmation, loadError = false, onRetry }: SubscriptionPanelProps) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!subscription && confirmation === 'idle' && !loadError) return null;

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

      {loadError && !subscription && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Typography variant="body2" color="text.secondary">
            Billing details didn't load.
          </Typography>
          {onRetry && (
            <Button variant="text" size="small" onClick={onRetry}>
              Try again
            </Button>
          )}
        </Box>
      )}

      {subscription && (
        <>
          <Typography
            variant="body2"
            color={subscription.status === 'past_due' ? 'error' : 'text.secondary'}
          >
            {describeSubscription(subscription)}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <ArrowButton
              variant="outlined"
              onClick={openPortal}
              disabled={opening}
              startIcon={<Icon name="credit_card" />}
            >
              {opening ? 'Opening billing…' : 'Manage billing'}
            </ArrowButton>
            {subscriptionLapsed(subscription) && (
              <Button component={RouterLink} to={ROUTE_PATHS.MONITOR} variant="text">
                View Monitor history
              </Button>
            )}
          </Box>
          <Typography role="status" variant="body2" color={error ? 'error' : 'text.secondary'} sx={{ '&:empty': { display: 'none' } }}>
            {error ?? (opening ? 'Opening Stripe billing…' : '')}
          </Typography>
        </>
      )}
    </Box>
  );
}
