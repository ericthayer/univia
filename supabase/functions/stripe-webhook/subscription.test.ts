import { describe, expect, it } from 'vitest';
import { eventTarget, toStoredSubscription } from './subscription';

const subscription = (overrides: Record<string, unknown> = {}) => ({
  object: 'subscription',
  id: 'sub_123',
  customer: 'cus_123',
  status: 'active',
  cancel_at_period_end: false,
  canceled_at: null,
  ended_at: null,
  metadata: { user_id: '00000000-0000-0000-0000-0000000000c1' },
  items: {
    data: [
      { quantity: 1, current_period_end: 1_900_000_000, price: { lookup_key: 'monitor_yearly', recurring: { interval: 'year' } } },
      { quantity: 2, current_period_end: 1_900_000_000, price: { lookup_key: 'monitor_extra_site_yearly', recurring: { interval: 'year' } } },
    ],
  },
  ...overrides,
});

describe('eventTarget', () => {
  it('finds the subscription for subscription, invoice and checkout events', () => {
    expect(eventTarget({ type: 'customer.subscription.updated', data: { object: { id: 'sub_1' } } }))
      .toEqual({ subscriptionId: 'sub_1', userIdHint: null });
    expect(eventTarget({ type: 'invoice.paid', data: { object: { parent: { subscription_details: { subscription: 'sub_2' } } } } }))
      .toEqual({ subscriptionId: 'sub_2', userIdHint: null });
    expect(eventTarget({ type: 'invoice.payment_failed', data: { object: { subscription: 'sub_3' } } }))
      .toEqual({ subscriptionId: 'sub_3', userIdHint: null });
    expect(eventTarget({
      type: 'checkout.session.completed',
      data: { object: { mode: 'subscription', subscription: 'sub_4', client_reference_id: 'user-1' } },
    })).toEqual({ subscriptionId: 'sub_4', userIdHint: 'user-1' });
  });

  it('ignores one-time checkouts, other events and malformed input', () => {
    expect(eventTarget({ type: 'checkout.session.completed', data: { object: { mode: 'payment' } } }).subscriptionId).toBeNull();
    expect(eventTarget({ type: 'charge.refunded', data: { object: { id: 'ch_1' } } }).subscriptionId).toBeNull();
    expect(eventTarget(null).subscriptionId).toBeNull();
    expect(eventTarget({ type: 'invoice.paid' }).subscriptionId).toBeNull();
  });
});

describe('toStoredSubscription', () => {
  it('reads the Monitor plan, interval, extra sites and period end', () => {
    expect(toStoredSubscription(subscription())).toEqual({
      id: 'sub_123',
      customer: 'cus_123',
      user_id: '00000000-0000-0000-0000-0000000000c1',
      status: 'active',
      plan: 'monitor',
      billing_interval: 'year',
      extra_sites: 2,
      cancel_at_period_end: false,
      current_period_end: 1_900_000_000,
      canceled_at: null,
      ended_at: null,
    });
  });

  it('uses the checkout hint only when metadata has no account', () => {
    expect(toStoredSubscription(subscription({ metadata: {} }), 'hint')?.user_id).toBe('hint');
    expect(toStoredSubscription(subscription(), 'hint')?.user_id).toBe('00000000-0000-0000-0000-0000000000c1');
  });

  it('has no plan when no item is a Monitor price, and falls back to the top-level period', () => {
    const stored = toStoredSubscription(subscription({
      current_period_end: 1_800_000_000,
      items: { data: [{ quantity: 1, price: { lookup_key: 'something_else' } }] },
    }));
    expect(stored?.plan).toBeNull();
    expect(stored?.extra_sites).toBe(0);
    expect(stored?.current_period_end).toBe(1_800_000_000);
  });

  it('prefers price metadata, so a price whose lookup key moved still counts', () => {
    const stored = toStoredSubscription(subscription({
      items: {
        data: [
          { quantity: 1, price: { lookup_key: null, metadata: { univia: 'monitor' }, recurring: { interval: 'month' } } },
          { quantity: 4, price: { lookup_key: 'monitor_monthly', metadata: { univia: 'extra_site' } } },
        ],
      },
    }));
    expect(stored?.plan).toBe('monitor');
    expect(stored?.billing_interval).toBe('month');
    expect(stored?.extra_sites).toBe(4);
  });

  it('accepts an expanded customer and rejects what is not a subscription', () => {
    expect(toStoredSubscription(subscription({ customer: { id: 'cus_9' } }))?.customer).toBe('cus_9');
    expect(toStoredSubscription(subscription({ status: 'weird' }))).toBeNull();
    expect(toStoredSubscription({ object: 'invoice', id: 'in_1' })).toBeNull();
  });
});
