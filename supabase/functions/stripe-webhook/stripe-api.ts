// Reads a subscription from the Stripe API. Every event is applied from the
// subscription as Stripe has it now, so late or repeated events cannot roll a
// plan back. The API version is pinned: the account's default (2017-04-06)
// predates prices and the item-level billing period this code reads.

export const STRIPE_API_VERSION = '2025-12-15.clover';

export type FetchResult =
  | { ok: true; subscription: unknown }
  | { ok: false; retry: boolean; code: string };

type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export async function fetchSubscription(
  id: string,
  secretKey: string,
  fetchImpl: FetchImpl = fetch,
): Promise<FetchResult> {
  if (!/^sub_[A-Za-z0-9]+$/.test(id)) return { ok: false, retry: false, code: 'bad_id' };

  let response: Response;
  try {
    response = await fetchImpl(`https://api.stripe.com/v1/subscriptions/${id}`, {
      headers: { Authorization: `Bearer ${secretKey}`, 'Stripe-Version': STRIPE_API_VERSION },
    });
  } catch {
    return { ok: false, retry: true, code: 'network' };
  }

  if (response.ok) {
    try {
      return { ok: true, subscription: await response.json() };
    } catch {
      return { ok: false, retry: true, code: 'bad_json' };
    }
  }
  // Every failure is retried, 404 included: a key for the wrong account or mode
  // also answers 404, and the event must still apply once the key is fixed.
  return { ok: false, retry: true, code: response.status === 404 ? 'not_found' : `http_${response.status}` };
}
