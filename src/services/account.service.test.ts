import { afterEach, describe, expect, it, vi } from 'vitest';

const ensureSession = vi.fn();
vi.mock('./session', () => ({ ensureSession: (...args: unknown[]) => ensureSession(...args) }));
const signOut = vi.fn(async (options?: unknown) => ({ error: null, options }));
vi.mock('./supabaseClient', () => ({ supabase: { auth: { signOut: (options?: unknown) => signOut(options) } }, supabasePublishableKey: 'pk' }));

import { clearDeletedSession, DeleteAccountError, deleteMyAccount } from './account.service';

function mockFetch(status: number, body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'resolved';
  } catch (error) {
    return error instanceof DeleteAccountError ? error.code : 'other';
  }
}

describe('deleteMyAccount', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    ensureSession.mockReset();
  });

  it('posts the confirmation with the signed-in token', async () => {
    ensureSession.mockResolvedValue({ access_token: 'jwt-1' });
    const fetchSpy = mockFetch(200, { deleted: true });
    await expect(deleteMyAccount()).resolves.toBeUndefined();
    expect(ensureSession).toHaveBeenCalledWith({ allowAnonymous: false });
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/functions\/v1\/delete-account$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ confirm: 'DELETE' });
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-1');
  });

  it('needs a real session', async () => {
    ensureSession.mockResolvedValue(null);
    const fetchSpy = mockFetch(200, { deleted: true });
    expect(await codeOf(deleteMyAccount())).toBe('sign_in_required');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('maps server refusals', async () => {
    ensureSession.mockResolvedValue({ access_token: 'jwt-1' });
    const fetchSpy = mockFetch(409, { error: 'admin_account' });
    expect(await codeOf(deleteMyAccount())).toBe('admin_account');
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }));
    expect(await codeOf(deleteMyAccount())).toBe('sign_in_required');
  });

  it('treats anything else as unavailable', async () => {
    ensureSession.mockResolvedValue({ access_token: 'jwt-1' });
    const fetchSpy = mockFetch(503, { error: 'unavailable' });
    expect(await codeOf(deleteMyAccount())).toBe('unavailable');
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    expect(await codeOf(deleteMyAccount())).toBe('unavailable');
    fetchSpy.mockRejectedValue(new TypeError('offline'));
    expect(await codeOf(deleteMyAccount())).toBe('unavailable');
  });
});

describe('clearDeletedSession', () => {
  it('signs out of this browser only', async () => {
    await clearDeletedSession();
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});
