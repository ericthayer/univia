import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SubscriptionSummary } from '../services/billing.service';

const fetchMySubscription = vi.fn();
vi.mock('../services/billing.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/billing.service')>()),
  fetchMySubscription: (...args: unknown[]) => fetchMySubscription(...args),
}));

import { CONFIRM_POLL_MS, CONFIRM_TIMEOUT_MS, useMySubscription } from './useMySubscription';

const active: SubscriptionSummary = {
  status: 'active',
  billingInterval: 'year',
  cancelAtPeriodEnd: false,
  currentPeriodEnd: '2027-12-01T00:00:00Z',
  endedAt: null,
};

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('useMySubscription', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMySubscription.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the subscription once when there is no checkout to confirm', async () => {
    fetchMySubscription.mockResolvedValue(active);
    const { result } = renderHook(() => useMySubscription('user-1', { confirmCheckout: false }));
    await flush(CONFIRM_POLL_MS * 3);
    expect(result.current).toMatchObject({ subscription: active, confirmation: 'idle', loadError: false });
    expect(fetchMySubscription).toHaveBeenCalledTimes(1);
  });

  it('waits for the webhook after Checkout, then reports success once', async () => {
    fetchMySubscription.mockResolvedValueOnce(null).mockResolvedValueOnce({ ...active, status: 'incomplete' }).mockResolvedValue(active);
    const onConfirmed = vi.fn();
    const { result } = renderHook(() => useMySubscription('user-1', { confirmCheckout: true, onConfirmed }));

    await flush();
    expect(result.current.confirmation).toBe('confirming');
    await flush(CONFIRM_POLL_MS * 2);
    expect(result.current.confirmation).toBe('confirmed');
    expect(onConfirmed).toHaveBeenCalledTimes(1);

    await flush(CONFIRM_POLL_MS * 3);
    expect(fetchMySubscription).toHaveBeenCalledTimes(3);
  });

  it('reports a failed read and reads again on retry', async () => {
    fetchMySubscription.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(active);
    const { result } = renderHook(() => useMySubscription('user-1', { confirmCheckout: false }));
    await flush();
    expect(result.current.loadError).toBe(true);

    act(() => result.current.reload());
    await flush();
    expect(result.current.loadError).toBe(false);
    expect(result.current.subscription).toEqual(active);
  });

  it('stops waiting after the timeout', async () => {
    fetchMySubscription.mockResolvedValue(null);
    const { result } = renderHook(() => useMySubscription('user-1', { confirmCheckout: true }));
    await flush(CONFIRM_TIMEOUT_MS + CONFIRM_POLL_MS);
    expect(result.current.confirmation).toBe('delayed');
  });
});
