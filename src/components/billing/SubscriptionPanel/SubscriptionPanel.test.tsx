import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';
import type { SubscriptionSummary } from '../../../services/billing.service';

const requestBillingSession = vi.fn();
vi.mock('../../../services/billing.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../services/billing.service')>()),
  requestBillingSession: (...args: unknown[]) => requestBillingSession(...args),
}));

import { SubscriptionPanel } from './SubscriptionPanel';
import { describeSubscription } from './describeSubscription';

const active: SubscriptionSummary = {
  status: 'active',
  billingInterval: 'year',
  cancelAtPeriodEnd: false,
  currentPeriodEnd: '2027-12-01T12:00:00Z',
  endedAt: null,
};

describe('describeSubscription', () => {
  it('says how the plan bills and when it renews', () => {
    expect(describeSubscription(active)).toBe('Billed yearly. Renews Dec 1, 2027.');
    expect(describeSubscription({ ...active, billingInterval: 'month' })).toBe('Billed monthly. Renews Dec 1, 2027.');
  });

  it('says when a cancelled plan stops', () => {
    expect(describeSubscription({ ...active, cancelAtPeriodEnd: true })).toBe('Cancelled. Monitor stays on until Dec 1, 2027.');
  });

  it('asks for a new card when a payment failed', () => {
    expect(describeSubscription({ ...active, status: 'past_due' })).toMatch(/Update your card/);
  });

  it('says when the plan ended', () => {
    expect(describeSubscription({ ...active, status: 'canceled', endedAt: '2027-01-05T12:00:00Z' }))
      .toBe('Your Monitor subscription ended Jan 5, 2027.');
  });
});

describe('SubscriptionPanel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    requestBillingSession.mockReset();
  });

  it('renders nothing for an account that never subscribed', () => {
    const { container } = renderWithTheme(<SubscriptionPanel subscription={null} confirmation="idle" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows payment confirmation progress after Checkout', () => {
    const { rerender } = renderWithTheme(<SubscriptionPanel subscription={null} confirmation="confirming" />);
    expect(screen.getByRole('status')).toHaveTextContent('Confirming your payment');
    rerender(<SubscriptionPanel subscription={active} confirmation="confirmed" />);
    expect(screen.getByRole('status')).toHaveTextContent('Monitor is on.');
  });

  it('opens the Stripe Customer Portal', async () => {
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign });
    requestBillingSession.mockResolvedValue('https://billing.stripe.com/p/session/test_1');
    const user = userEvent.setup();
    renderWithTheme(<SubscriptionPanel subscription={active} confirmation="idle" />);

    await user.click(screen.getByRole('button', { name: /manage billing/i }));
    expect(requestBillingSession).toHaveBeenCalledWith({ action: 'portal' });
    expect(assign).toHaveBeenCalledWith('https://billing.stripe.com/p/session/test_1');
  });

  it('says so when the Portal does not open', async () => {
    requestBillingSession.mockRejectedValue(new Error('down'));
    const user = userEvent.setup();
    renderWithTheme(<SubscriptionPanel subscription={active} confirmation="idle" />);

    await user.click(screen.getByRole('button', { name: /manage billing/i }));
    expect(screen.getByRole('alert')).toHaveTextContent("Billing didn't open.");
    expect(screen.getByRole('button', { name: /manage billing/i })).toBeEnabled();
  });
});
