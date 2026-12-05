import { describe, expect, it, vi } from 'vitest';
import { type BucketApi, deleteStripeCustomer, removeUserFiles } from './cleanup';

const USER = '11111111-2222-3333-4444-555555555555';

function stripeReply(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

describe('deleteStripeCustomer', () => {
  it('sends DELETE for the customer', async () => {
    const fetchImpl = stripeReply(200, { id: 'cus_123', deleted: true });
    expect(await deleteStripeCustomer('cus_123', 'sk_test_x', fetchImpl)).toEqual({ ok: true, count: 1 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.stripe.com/v1/customers/cus_123');
    expect(init.method).toBe('DELETE');
    expect(init.body).toBeUndefined();
  });

  it('treats a missing customer as already deleted', async () => {
    const fetchImpl = stripeReply(404, { error: { code: 'resource_missing' } });
    expect(await deleteStripeCustomer('cus_123', 'sk_test_x', fetchImpl)).toEqual({ ok: true, count: 0 });
  });

  it('fails on other Stripe errors so nothing else is deleted', async () => {
    const fetchImpl = stripeReply(500, { error: { type: 'api_error' } });
    expect(await deleteStripeCustomer('cus_123', 'sk_test_x', fetchImpl)).toEqual({ ok: false, code: 'api_error' });
  });

  it('refuses a malformed id without calling Stripe', async () => {
    const fetchImpl = stripeReply(200, {});
    expect(await deleteStripeCustomer('cus_1/../x', 'sk_test_x', fetchImpl)).toEqual({ ok: false, code: 'bad_customer_id' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

function fakeBucket(tree: Record<string, { name: string; id: string | null }[]>, removeError = false) {
  const removed: string[][] = [];
  const bucket: BucketApi = {
    list: vi.fn(async (path: string) => ({ data: tree[path] ?? [], error: null })),
    remove: vi.fn(async (paths: string[]) => {
      removed.push(paths);
      return { error: removeError ? { message: 'nope' } : null };
    }),
  };
  return { bucket, removed };
}

describe('removeUserFiles', () => {
  it('walks letter folders and removes every file', async () => {
    const { bucket, removed } = fakeBucket({
      [USER]: [{ name: 'letter-a', id: null }, { name: 'stray.pdf', id: 'f0' }],
      [`${USER}/letter-a`]: [{ name: 'scan.pdf', id: 'f1' }, { name: 'page.png', id: 'f2' }],
    });
    expect(await removeUserFiles(bucket, USER)).toEqual({ ok: true, count: 3 });
    expect(removed.flat().sort()).toEqual([`${USER}/letter-a/page.png`, `${USER}/letter-a/scan.pdf`, `${USER}/stray.pdf`]);
  });

  it('walks folders at any depth', async () => {
    const { bucket, removed } = fakeBucket({
      [USER]: [{ name: 'a', id: null }],
      [`${USER}/a`]: [{ name: 'b', id: null }],
      [`${USER}/a/b`]: [{ name: 'c', id: null }],
      [`${USER}/a/b/c`]: [{ name: 'deep.pdf', id: 'f9' }],
    });
    expect(await removeUserFiles(bucket, USER)).toEqual({ ok: true, count: 1 });
    expect(removed.flat()).toEqual([`${USER}/a/b/c/deep.pdf`]);
  });

  it('removes in batches of 100', async () => {
    const files = Array.from({ length: 250 }, (_, i) => ({ name: `f${i}.pdf`, id: `id${i}` }));
    const { bucket, removed } = fakeBucket({ [USER]: files });
    expect(await removeUserFiles(bucket, USER)).toEqual({ ok: true, count: 250 });
    expect(removed.map((batch) => batch.length)).toEqual([100, 100, 50]);
  });

  it('does nothing for an account with no files', async () => {
    const { bucket } = fakeBucket({});
    expect(await removeUserFiles(bucket, USER)).toEqual({ ok: true, count: 0 });
    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it('reports a failed remove', async () => {
    const { bucket } = fakeBucket({ [USER]: [{ name: 'a.pdf', id: 'f1' }] }, true);
    expect(await removeUserFiles(bucket, USER)).toEqual({ ok: false, code: 'remove_failed' });
  });

  it('refuses a path that is not a user id', async () => {
    const { bucket } = fakeBucket({});
    expect(await removeUserFiles(bucket, '../other')).toEqual({ ok: false, code: 'bad_user_id' });
    expect(bucket.list).not.toHaveBeenCalled();
  });
});
