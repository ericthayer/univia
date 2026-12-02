import { describe, expect, it, vi } from 'vitest';
import { fetchSubscription, STRIPE_API_VERSION } from './stripe-api';

const respond = (status: number, body: unknown = {}) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('fetchSubscription', () => {
  it('reads the subscription with the pinned API version', async () => {
    const fetchImpl = respond(200, { object: 'subscription', id: 'sub_1' });
    expect(await fetchSubscription('sub_1', 'sk_test_1', fetchImpl)).toEqual({ ok: true, subscription: { object: 'subscription', id: 'sub_1' } });
    expect(fetchImpl).toHaveBeenCalledWith('https://api.stripe.com/v1/subscriptions/sub_1', {
      headers: { Authorization: 'Bearer sk_test_1', 'Stripe-Version': STRIPE_API_VERSION },
    });
  });

  it('does not retry a missing subscription, and retries everything else', async () => {
    expect(await fetchSubscription('sub_1', 'k', respond(404))).toEqual({ ok: false, retry: false, code: 'not_found' });
    expect(await fetchSubscription('sub_1', 'k', respond(401))).toEqual({ ok: false, retry: true, code: 'http_401' });
    expect(await fetchSubscription('sub_1', 'k', respond(500))).toEqual({ ok: false, retry: true, code: 'http_500' });
    expect(await fetchSubscription('sub_1', 'k', vi.fn().mockRejectedValue(new Error('down')))).toEqual({ ok: false, retry: true, code: 'network' });
  });

  it('refuses ids that are not subscription ids without calling Stripe', async () => {
    const fetchImpl = respond(200);
    expect(await fetchSubscription('../customers', 'k', fetchImpl)).toEqual({ ok: false, retry: false, code: 'bad_id' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
