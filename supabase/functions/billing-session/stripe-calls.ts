import { type FetchImpl, stripeRequest } from '../_shared/stripe.ts';
import { type BillingInterval, LOOKUP_KEY } from './decision.ts';

// The Stripe calls this function makes. Each returns the one value it needs, or
// an error code for the log.

export type CallResult = { ok: true; value: string } | { ok: false; code: string };

function stringField(data: Record<string, unknown>, field: string): string | null {
  const value = data[field];
  return typeof value === 'string' && value ? value : null;
}

/** The active Monitor price for an interval, found by lookup key. */
export async function findMonitorPrice(interval: BillingInterval, key: string, fetchImpl?: FetchImpl): Promise<CallResult> {
  const result = await stripeRequest('GET', 'prices', key, {
    params: { 'lookup_keys[]': LOOKUP_KEY[interval], active: true, limit: 1 },
    fetchImpl,
  });
  if (!result.ok) return { ok: false, code: result.code };
  const first = Array.isArray(result.data.data) ? result.data.data[0] : null;
  const id = typeof first === 'object' && first !== null ? (first as Record<string, unknown>).id : null;
  return typeof id === 'string' && id.startsWith('price_') ? { ok: true, value: id } : { ok: false, code: 'price_missing' };
}

/**
 * Creates the account's Stripe customer. The idempotency key makes a double
 * click (within Stripe's 24 hours) return the same customer instead of a second one.
 */
export async function createCustomer(userId: string, email: string | null, key: string, fetchImpl?: FetchImpl): Promise<CallResult> {
  const result = await stripeRequest('POST', 'customers', key, {
    params: { email: email ?? undefined, 'metadata[user_id]': userId },
    idempotencyKey: `univia-customer-${userId}`,
    fetchImpl,
  });
  if (!result.ok) return { ok: false, code: result.code };
  const id = stringField(result.data, 'id');
  return id?.startsWith('cus_') ? { ok: true, value: id } : { ok: false, code: 'bad_customer' };
}

export interface CheckoutInput {
  userId: string;
  customerId: string;
  priceId: string;
  base: string;
}

/**
 * A hosted Checkout page for one Monitor subscription. The account id rides on
 * the session and on the subscription, which is how the webhook finds the account.
 */
export async function createCheckoutSession(input: CheckoutInput, key: string, fetchImpl?: FetchImpl): Promise<CallResult> {
  const result = await stripeRequest('POST', 'checkout/sessions', key, {
    params: {
      mode: 'subscription',
      customer: input.customerId,
      client_reference_id: input.userId,
      'line_items[0][price]': input.priceId,
      'line_items[0][quantity]': 1,
      'metadata[user_id]': input.userId,
      'subscription_data[metadata][user_id]': input.userId,
      success_url: `${input.base}/settings?checkout=success`,
      cancel_url: `${input.base}/pricing?checkout=cancelled`,
    },
    fetchImpl,
  });
  if (!result.ok) return { ok: false, code: result.code };
  const url = stringField(result.data, 'url');
  return url?.startsWith('https://') ? { ok: true, value: url } : { ok: false, code: 'bad_session' };
}

/**
 * Expires the customer's Checkout pages that are still open, so only the newest
 * one can be paid. Two tabs (or a back button) otherwise leave two payable pages
 * that would each start a separately billed subscription.
 */
export async function expireOpenCheckouts(customerId: string, key: string, fetchImpl?: FetchImpl): Promise<CallResult> {
  const listed = await stripeRequest('GET', 'checkout/sessions', key, {
    params: { customer: customerId, status: 'open', limit: 100 },
    fetchImpl,
  });
  if (!listed.ok) return { ok: false, code: listed.code };
  const sessions = Array.isArray(listed.data.data) ? listed.data.data : [];
  let expired = 0;
  for (const session of sessions) {
    const id = typeof session === 'object' && session !== null ? (session as Record<string, unknown>).id : null;
    if (typeof id !== 'string' || !/^cs_[A-Za-z0-9_]+$/.test(id)) continue;
    const result = await stripeRequest('POST', `checkout/sessions/${id}/expire`, key, { fetchImpl });
    // Already completed or expired since the list: nothing left to pay on it.
    if (!result.ok && result.status !== 400) return { ok: false, code: result.code };
    expired += 1;
  }
  return { ok: true, value: String(expired) };
}

/** A Customer Portal session: card, invoices, switching period, cancelling. */
export async function createPortalSession(customerId: string, base: string, key: string, fetchImpl?: FetchImpl): Promise<CallResult> {
  const result = await stripeRequest('POST', 'billing_portal/sessions', key, {
    params: { customer: customerId, return_url: `${base}/settings` },
    fetchImpl,
  });
  if (!result.ok) return { ok: false, code: result.code };
  const url = stringField(result.data, 'url');
  return url?.startsWith('https://') ? { ok: true, value: url } : { ok: false, code: 'bad_session' };
}
