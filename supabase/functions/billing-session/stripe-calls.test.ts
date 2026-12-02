import { describe, expect, it, vi } from 'vitest';
import { STRIPE_API_VERSION } from '../_shared/stripe';
import { createCheckoutSession, createCustomer, createPortalSession, expireOpenCheckouts, findMonitorPrice } from './stripe-calls';

const respond = (status: number, body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

function sent(fetchImpl: ReturnType<typeof vi.fn>): { url: string; init: RequestInit; form: URLSearchParams } {
  const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
  return { url, init, form: new URLSearchParams(typeof init.body === 'string' ? init.body : '') };
}

describe('findMonitorPrice', () => {
  it('looks the price up by lookup key with the pinned API version', async () => {
    const fetchImpl = respond(200, { data: [{ id: 'price_Y' }] });
    expect(await findMonitorPrice('year', 'sk_test_1', fetchImpl)).toEqual({ ok: true, value: 'price_Y' });
    const { url, init } = sent(fetchImpl);
    expect(url).toBe('https://api.stripe.com/v1/prices?lookup_keys%5B%5D=monitor_yearly&active=true&limit=1');
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer sk_test_1', 'Stripe-Version': STRIPE_API_VERSION });
  });

  it('reports a missing price', async () => {
    expect(await findMonitorPrice('month', 'k', respond(200, { data: [] }))).toEqual({ ok: false, code: 'price_missing' });
  });
});

describe('createCustomer', () => {
  it('tags the customer with the account and makes retries return the same one', async () => {
    const fetchImpl = respond(200, { id: 'cus_1' });
    expect(await createCustomer('user-1', 'a@b.co', 'k', fetchImpl)).toEqual({ ok: true, value: 'cus_1' });
    const { init, form } = sent(fetchImpl);
    expect(init.headers).toMatchObject({ 'Idempotency-Key': 'univia-customer-user-1' });
    expect(form.get('metadata[user_id]')).toBe('user-1');
    expect(form.get('email')).toBe('a@b.co');
  });

  it('passes on Stripe errors', async () => {
    expect(await createCustomer('u', null, 'k', respond(400, { error: { code: 'email_invalid' } }))).toEqual({ ok: false, code: 'email_invalid' });
    expect(await createCustomer('u', null, 'k', vi.fn().mockRejectedValue(new Error('down')))).toEqual({ ok: false, code: 'network' });
  });
});

describe('createCheckoutSession', () => {
  it('puts the account on the session and on the subscription', async () => {
    const fetchImpl = respond(200, { url: 'https://checkout.stripe.com/c/pay/cs_1' });
    const result = await createCheckoutSession(
      { userId: 'user-1', customerId: 'cus_1', priceId: 'price_Y', base: 'https://univia.help' },
      'k',
      fetchImpl,
    );
    expect(result).toEqual({ ok: true, value: 'https://checkout.stripe.com/c/pay/cs_1' });
    const { url, form } = sent(fetchImpl);
    expect(url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(Object.fromEntries(form)).toEqual({
      mode: 'subscription',
      customer: 'cus_1',
      client_reference_id: 'user-1',
      'line_items[0][price]': 'price_Y',
      'line_items[0][quantity]': '1',
      'metadata[user_id]': 'user-1',
      'subscription_data[metadata][user_id]': 'user-1',
      success_url: 'https://univia.help/settings?checkout=success',
      cancel_url: 'https://univia.help/pricing?checkout=cancelled',
    });
  });
});

describe('expireOpenCheckouts', () => {
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

  it('expires every open Checkout page of the customer', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(reply(200, { data: [{ id: 'cs_test_a' }, { id: 'cs_test_b' }] }))
      .mockResolvedValueOnce(reply(200, { id: 'cs_test_a', status: 'expired' }))
      // Paid or expired since the list: Stripe answers 400, which is fine.
      .mockResolvedValueOnce(reply(400, { error: { type: 'invalid_request_error' } }));

    expect(await expireOpenCheckouts('cus_1', 'k', fetchImpl)).toEqual({ ok: true, value: '2' });
    const urls = fetchImpl.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      'https://api.stripe.com/v1/checkout/sessions?customer=cus_1&status=open&limit=100',
      'https://api.stripe.com/v1/checkout/sessions/cs_test_a/expire',
      'https://api.stripe.com/v1/checkout/sessions/cs_test_b/expire',
    ]);
  });

  it('stops when Stripe cannot be reached', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(reply(200, { data: [{ id: 'cs_test_a' }] }))
      .mockResolvedValueOnce(reply(500, {}));
    expect(await expireOpenCheckouts('cus_1', 'k', fetchImpl)).toEqual({ ok: false, code: 'http_500' });
  });
});

describe('createPortalSession', () => {
  it('returns to Account Settings', async () => {
    const fetchImpl = respond(200, { url: 'https://billing.stripe.com/p/session/x' });
    expect(await createPortalSession('cus_1', 'https://univia.help', 'k', fetchImpl)).toEqual({
      ok: true,
      value: 'https://billing.stripe.com/p/session/x',
    });
    expect(Object.fromEntries(sent(fetchImpl).form)).toEqual({ customer: 'cus_1', return_url: 'https://univia.help/settings' });
  });

  it('reports a missing Portal configuration', async () => {
    const fetchImpl = respond(400, { error: { type: 'invalid_request_error' } });
    expect(await createPortalSession('cus_1', 'b', 'k', fetchImpl)).toEqual({ ok: false, code: 'invalid_request_error' });
  });
});
