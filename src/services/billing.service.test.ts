import { afterEach, describe, expect, it, vi } from 'vitest';

const ensureSession = vi.fn();
vi.mock('./session', () => ({ ensureSession: (...args: unknown[]) => ensureSession(...args) }));
let mockRows: unknown[] = [];
vi.mock('./supabaseClient', () => {
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: () => Promise.resolve({ data: mockRows, error: null }),
  };
  return { supabase: { from: () => query }, supabasePublishableKey: 'pk' };
});

import { BillingError, fetchMySubscription, requestBillingSession, subscriptionGrantsAccess } from './billing.service';

function mockFetch(status: number, body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'resolved';
  } catch (error) {
    return error instanceof BillingError ? error.code : 'other';
  }
}

describe('requestBillingSession', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    ensureSession.mockReset();
  });

  it('posts the request with the signed-in token and returns the Stripe URL', async () => {
    ensureSession.mockResolvedValue({ access_token: 'jwt-1' });
    const fetchSpy = mockFetch(200, { url: 'https://checkout.stripe.com/c/pay/cs_1' });

    await expect(requestBillingSession({ action: 'checkout', interval: 'year' })).resolves.toBe('https://checkout.stripe.com/c/pay/cs_1');
    expect(ensureSession).toHaveBeenCalledWith({ allowAnonymous: false });
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/functions\/v1\/billing-session$/);
    expect(init.headers).toMatchObject({ Authorization: 'Bearer jwt-1' });
    expect(init.body).toBe(JSON.stringify({ action: 'checkout', interval: 'year' }));
  });

  it('never creates a guest session for billing', async () => {
    ensureSession.mockResolvedValue(null);
    expect(await codeOf(requestBillingSession({ action: 'portal' }))).toBe('sign_in_required');
  });

  it("passes the server's reason through and hides unknown ones", async () => {
    ensureSession.mockResolvedValue({ access_token: 'jwt-1' });
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply(409, { error: 'already_subscribed' }))
      .mockResolvedValueOnce(reply(500, { error: 'something internal' }))
      .mockResolvedValueOnce(reply(200, { url: 'javascript:alert(1)' }));

    expect(await codeOf(requestBillingSession({ action: 'portal' }))).toBe('already_subscribed');
    expect(await codeOf(requestBillingSession({ action: 'portal' }))).toBe('unavailable');
    expect(await codeOf(requestBillingSession({ action: 'portal' }))).toBe('unavailable');
  });
});

describe('subscriptionGrantsAccess', () => {
  it('matches the database rule', () => {
    const base = { billingInterval: null, cancelAtPeriodEnd: false, currentPeriodEnd: null, endedAt: null };
    for (const status of ['active', 'trialing', 'past_due']) expect(subscriptionGrantsAccess({ ...base, status })).toBe(true);
    for (const status of ['incomplete', 'canceled', 'unpaid', 'paused']) expect(subscriptionGrantsAccess({ ...base, status })).toBe(false);
    expect(subscriptionGrantsAccess(null)).toBe(false);
  });
});

describe('fetchMySubscription', () => {
  const row = (status: string, ended_at: string | null = null) => ({
    status, billing_interval: 'year', cancel_at_period_end: false, current_period_end: null, ended_at,
  });

  it('prefers the subscription giving access over a more recently touched ended one', async () => {
    mockRows = [row('canceled', '2026-12-01T00:00:00Z'), row('active')];
    expect((await fetchMySubscription('u'))?.status).toBe('active');
  });

  it('falls back to the most recent one, or null', async () => {
    mockRows = [row('canceled'), row('incomplete_expired')];
    expect((await fetchMySubscription('u'))?.status).toBe('canceled');
    mockRows = [];
    expect(await fetchMySubscription('u')).toBeNull();
  });
});
