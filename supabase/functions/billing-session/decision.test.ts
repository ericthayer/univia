import { describe, expect, it } from 'vitest';
import { type CheckoutFacts, checkoutRefusal, OPEN_SUBSCRIPTION_STATUSES, parseBillingRequest, portalRefusal, returnBase } from './decision';

const buyer: CheckoutFacts = {
  isAnonymous: false,
  accountActive: true,
  isAdmin: false,
  liveMode: true,
  hasOpenSubscription: false,
  hasFreeProgram: false,
};

describe('parseBillingRequest', () => {
  it('defaults Checkout to yearly', () => {
    expect(parseBillingRequest({ action: 'checkout' })).toEqual({ action: 'checkout', interval: 'year' });
    expect(parseBillingRequest({ action: 'checkout', interval: 'month' })).toEqual({ action: 'checkout', interval: 'month' });
    expect(parseBillingRequest({ action: 'portal' })).toEqual({ action: 'portal', interval: 'year' });
  });

  it('rejects anything else', () => {
    for (const body of [null, [], 'checkout', {}, { action: 'refund' }, { action: 'checkout', interval: 'week' }]) {
      expect(parseBillingRequest(body)).toBeNull();
    }
  });
});

describe('checkoutRefusal', () => {
  it('lets an active account without Monitor buy it in live mode', () => {
    expect(checkoutRefusal(buyer)).toBeNull();
  });

  it('keeps guests and suspended accounts out', () => {
    expect(checkoutRefusal({ ...buyer, isAnonymous: true })).toBe('sign_in_required');
    expect(checkoutRefusal({ ...buyer, accountActive: false })).toBe('account_inactive');
  });

  it('sells to admins only while Stripe is in test mode', () => {
    expect(checkoutRefusal({ ...buyer, liveMode: false })).toBe('not_on_sale');
    expect(checkoutRefusal({ ...buyer, liveMode: false, isAdmin: true })).toBeNull();
  });

  it('sends existing subscribers and free-plan members elsewhere instead of billing twice', () => {
    expect(checkoutRefusal({ ...buyer, hasOpenSubscription: true })).toBe('already_subscribed');
    expect(checkoutRefusal({ ...buyer, hasFreeProgram: true })).toBe('has_free_plan');
  });
});

describe('OPEN_SUBSCRIPTION_STATUSES', () => {
  it('counts a subscription that can still be paid, and not one that has ended', () => {
    expect(OPEN_SUBSCRIPTION_STATUSES).toContain('incomplete');
    expect(OPEN_SUBSCRIPTION_STATUSES).not.toContain('incomplete_expired');
    expect(OPEN_SUBSCRIPTION_STATUSES).not.toContain('canceled');
  });
});

describe('portalRefusal', () => {
  it('stays open to inactive accounts so they can cancel or fix a card', () => {
    expect(portalRefusal({ ...buyer, accountActive: false, hasBillingAccount: true })).toBeNull();
  });

  it('needs a Stripe customer', () => {
    expect(portalRefusal({ ...buyer, hasBillingAccount: true })).toBeNull();
    expect(portalRefusal({ ...buyer, hasBillingAccount: false })).toBe('no_billing_account');
    expect(portalRefusal({ ...buyer, isAnonymous: true, hasBillingAccount: true })).toBe('sign_in_required');
  });
});

describe('returnBase', () => {
  const allowed = new Set(['http://localhost:5173', 'https://univia.help']);

  it('returns to an allowed page origin, otherwise the app URL', () => {
    expect(returnBase('http://localhost:5173', allowed, 'https://univia.help')).toBe('http://localhost:5173');
    expect(returnBase('https://evil.example', allowed, 'https://univia.help/')).toBe('https://univia.help');
    expect(returnBase(null, allowed, 'https://univia.help')).toBe('https://univia.help');
  });
});
