import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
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

  it('asks for a new card when a payment failed, and says Monitor stays on meanwhile', () => {
    expect(describeSubscription({ ...active, status: 'past_due' })).toMatch(/Update your card/);
    expect(describeSubscription({ ...active, status: 'past_due' })).toMatch(/stays on while Stripe retries/);
  });

  it('says scans stopped and history is kept once retries run out', () => {
    expect(describeSubscription({ ...active, status: 'unpaid' })).toMatch(/weekly scans have stopped/);
    expect(describeSubscription({ ...active, status: 'unpaid' })).toMatch(/stay in Monitor to read/);
  });

  it('does not call a plan that can still recover ended', () => {
    expect(describeSubscription({ ...active, status: 'incomplete' })).toMatch(/first payment/);
    expect(describeSubscription({ ...active, status: 'unpaid' })).toMatch(/payments failed/);
    expect(describeSubscription({ ...active, status: 'paused' })).toMatch(/paused/);
  });

  it('says when the plan ended', () => {
    expect(describeSubscription({ ...active, status: 'canceled', endedAt: '2027-01-05T12:00:00Z' }))
      .toBe('Your Monitor subscription ended Jan 5, 2027. Your sites, scan history and Remediation Records stay in Monitor to read.');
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

  it('offers a retry when billing details did not load', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    renderWithTheme(<SubscriptionPanel subscription={null} confirmation="idle" loadError onRetry={onRetry} />);
    expect(screen.getByText("Billing details didn't load.")).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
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
    expect(screen.getByText('Opening Stripe billing…')).toBeInTheDocument();
    expect(assign).toHaveBeenCalledWith('https://billing.stripe.com/p/session/test_1');
  });

  it('links to Monitor history once the plan has ended', () => {
    renderWithTheme(
      <MemoryRouter>
        <SubscriptionPanel subscription={{ ...active, status: 'canceled', endedAt: '2027-01-05T12:00:00Z' }} confirmation="idle" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'View Monitor history' })).toHaveAttribute('href', '/monitor');
  });

  it('does not link to Monitor history while the plan is on', () => {
    renderWithTheme(<SubscriptionPanel subscription={{ ...active, status: 'past_due' }} confirmation="idle" />);
    expect(screen.queryByRole('link', { name: 'View Monitor history' })).not.toBeInTheDocument();
  });

  it('says so when the Portal does not open', async () => {
    requestBillingSession.mockRejectedValue(new Error('down'));
    const user = userEvent.setup();
    renderWithTheme(<SubscriptionPanel subscription={active} confirmation="idle" />);

    await user.click(screen.getByRole('button', { name: /manage billing/i }));
    expect(screen.getByText("Billing didn't open. Try again in a minute.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /manage billing/i })).toBeEnabled();
  });
});
