// Turns Stripe events and subscriptions into what public.stripe_apply_event() stores.
// Prices are recognised by their `univia` metadata ('monitor' or 'extra_site'),
// which stays on a price for good, so the same code works in the sandbox and in
// live mode without price ids in configuration. The lookup key is a fallback
// only: Stripe moves it to a replacement price while existing subscriptions
// keep the old one.

export const MONITOR_LOOKUP_KEYS: ReadonlySet<string> = new Set(['monitor_monthly', 'monitor_yearly']);
export const EXTRA_SITE_LOOKUP_KEYS: ReadonlySet<string> = new Set([
  'monitor_extra_site_monthly',
  'monitor_extra_site_yearly',
]);

const STATUSES: ReadonlySet<string> = new Set([
  'incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused',
]);
const MAX_EXTRA_SITES = 100;

export interface StoredSubscription {
  id: string;
  customer: string;
  user_id: string | null;
  status: string;
  plan: 'monitor' | null;
  billing_interval: 'month' | 'year' | null;
  extra_sites: number;
  cancel_at_period_end: boolean;
  current_period_end: number | null;
  canceled_at: number | null;
  ended_at: number | null;
}

export interface EventTarget {
  subscriptionId: string | null;
  /** Checkout's client_reference_id: the account that started the purchase. */
  userIdHint: string | null;
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function idOf(value: unknown): string | null {
  if (typeof value === 'string' && value) return value;
  if (isObject(value) && typeof value.id === 'string' && value.id) return value.id;
  return null;
}

function seconds(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** The subscription an event concerns, if any. */
export function eventTarget(event: unknown): EventTarget {
  const none: EventTarget = { subscriptionId: null, userIdHint: null };
  if (!isObject(event) || typeof event.type !== 'string' || !isObject(event.data)) return none;
  const object = event.data.object;
  if (!isObject(object)) return none;

  if (event.type.startsWith('customer.subscription.')) {
    return { subscriptionId: idOf(object.id), userIdHint: null };
  }
  if (event.type.startsWith('invoice.')) {
    // 2025-03-31 and later: invoice.parent.subscription_details.subscription.
    const parent = isObject(object.parent) ? object.parent : null;
    const details = parent && isObject(parent.subscription_details) ? parent.subscription_details : null;
    return { subscriptionId: idOf(details?.subscription) ?? idOf(object.subscription), userIdHint: null };
  }
  if (event.type === 'checkout.session.completed' && object.mode === 'subscription') {
    const hint = typeof object.client_reference_id === 'string' ? object.client_reference_id : null;
    return { subscriptionId: idOf(object.subscription), userIdHint: hint };
  }
  return none;
}

type PriceKind = 'monitor' | 'extra_site' | null;

function priceKind(item: JsonObject): PriceKind {
  const price = isObject(item.price) ? item.price : null;
  if (!price) return null;
  const metadata = isObject(price.metadata) ? price.metadata : {};
  if (metadata.univia === 'monitor' || metadata.univia === 'extra_site') return metadata.univia;
  const key = typeof price.lookup_key === 'string' ? price.lookup_key : '';
  if (MONITOR_LOOKUP_KEYS.has(key)) return 'monitor';
  if (EXTRA_SITE_LOOKUP_KEYS.has(key)) return 'extra_site';
  return null;
}

/** Reduces a subscription fetched from Stripe. Returns null if it is not one. */
export function toStoredSubscription(subscription: unknown, userIdHint: string | null = null): StoredSubscription | null {
  if (!isObject(subscription) || subscription.object !== 'subscription') return null;
  const id = idOf(subscription.id);
  const customer = idOf(subscription.customer);
  const status = typeof subscription.status === 'string' ? subscription.status : '';
  if (!id || !customer || !STATUSES.has(status)) return null;

  const items = isObject(subscription.items) && Array.isArray(subscription.items.data)
    ? subscription.items.data.filter(isObject)
    : [];
  const base = items.find((item) => priceKind(item) === 'monitor');
  const extra = items.find((item) => priceKind(item) === 'extra_site');

  const price = base && isObject(base.price) ? base.price : null;
  const recurring = price && isObject(price.recurring) ? price.recurring : null;
  const interval = recurring?.interval === 'month' || recurring?.interval === 'year' ? recurring.interval : null;

  const quantity = typeof extra?.quantity === 'number' && Number.isInteger(extra.quantity) ? extra.quantity : 0;
  const metadata = isObject(subscription.metadata) ? subscription.metadata : {};
  const metadataUser = typeof metadata.user_id === 'string' && metadata.user_id ? metadata.user_id : null;

  return {
    id,
    customer,
    user_id: metadataUser ?? userIdHint,
    status,
    plan: base ? 'monitor' : null,
    billing_interval: interval,
    extra_sites: Math.min(Math.max(quantity, 0), MAX_EXTRA_SITES),
    cancel_at_period_end: subscription.cancel_at_period_end === true,
    // 2025-03-31 and later keep the period on each item.
    current_period_end: seconds(base?.current_period_end) ?? seconds(subscription.current_period_end),
    canceled_at: seconds(subscription.canceled_at),
    ended_at: seconds(subscription.ended_at),
  };
}
