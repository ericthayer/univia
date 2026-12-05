// Minimal Stripe REST client for Edge Functions: form-encoded requests with a
// pinned API version, so the account's default version (2017-04-06) never
// changes what these functions send or read. No SDK, to keep cold starts small.

export const STRIPE_API_VERSION = '2025-12-15.clover';

export type StripeParams = Record<string, string | number | boolean | undefined>;

export type StripeResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; code: string };

export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export interface StripeRequestOptions {
  params?: StripeParams;
  idempotencyKey?: string;
  fetchImpl?: FetchImpl;
}

/** Flat form encoding; nested keys are written by the caller as `a[b][c]`. */
export function formEncode(params: StripeParams): string {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) body.append(key, String(value));
  }
  return body.toString();
}

/** True for a live-mode secret or restricted key. Test-mode keys sell to admins only. */
export function isLiveKey(secretKey: string): boolean {
  return /^(sk|rk)_live_/.test(secretKey);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function stripeRequest(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  secretKey: string,
  { params = {}, idempotencyKey, fetchImpl = fetch }: StripeRequestOptions = {},
): Promise<StripeResult> {
  const encoded = formEncode(params);
  const url = `https://api.stripe.com/v1/${path}${method === 'GET' && encoded ? `?${encoded}` : ''}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secretKey}`,
    'Stripe-Version': STRIPE_API_VERSION,
  };
  if (method === 'POST') headers['Content-Type'] = 'application/x-www-form-urlencoded';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  let response: Response;
  try {
    response = await fetchImpl(url, { method, headers, body: method === 'POST' ? encoded : undefined });
  } catch {
    return { ok: false, status: 0, code: 'network' };
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Handled below: a success without JSON is still a failure.
  }

  if (response.ok && isRecord(body)) return { ok: true, data: body };
  const error = isRecord(body) && isRecord(body.error) ? body.error : null;
  const code = typeof error?.code === 'string' ? error.code : typeof error?.type === 'string' ? error.type : `http_${response.status}`;
  return { ok: false, status: response.status, code };
}
