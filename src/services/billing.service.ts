import { ensureSession } from './session';
import { supabase } from './supabaseClient';
import { getSupabaseFunctionHeaders, getSupabaseFunctionUrl } from './supabaseFunctions';

const BILLING_FUNCTION = 'billing-session';

export type BillingInterval = 'month' | 'year';

export type BillingErrorCode =
  | 'sign_in_required'
  | 'account_inactive'
  | 'not_on_sale'
  | 'already_subscribed'
  | 'has_free_plan'
  | 'no_billing_account'
  | 'unavailable';

const KNOWN_CODES: ReadonlySet<string> = new Set<BillingErrorCode>([
  'sign_in_required', 'account_inactive', 'not_on_sale', 'already_subscribed', 'has_free_plan', 'no_billing_account',
]);

export class BillingError extends Error {
  readonly code: BillingErrorCode;

  constructor(code: BillingErrorCode) {
    super(code);
    this.name = 'BillingError';
    this.code = code;
  }
}

export type BillingSessionRequest = { action: 'checkout'; interval: BillingInterval } | { action: 'portal' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Asks the server for a Stripe Checkout or Customer Portal URL. The caller sends
 * the browser there; access changes only when Stripe's webhook confirms payment.
 */
export async function requestBillingSession(request: BillingSessionRequest): Promise<string> {
  const session = await ensureSession({ allowAnonymous: false });
  if (!session) throw new BillingError('sign_in_required');

  let response: Response;
  try {
    response = await fetch(getSupabaseFunctionUrl(BILLING_FUNCTION), {
      method: 'POST',
      headers: getSupabaseFunctionHeaders(session.access_token),
      body: JSON.stringify(request),
    });
  } catch {
    throw new BillingError('unavailable');
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Treated as unavailable below.
  }

  if (response.ok && isRecord(payload) && typeof payload.url === 'string' && payload.url.startsWith('https://')) {
    return payload.url;
  }
  if (response.status === 401) throw new BillingError('sign_in_required');
  const code = isRecord(payload) && typeof payload.error === 'string' && KNOWN_CODES.has(payload.error)
    ? (payload.error as BillingErrorCode)
    : 'unavailable';
  throw new BillingError(code);
}

export interface SubscriptionSummary {
  status: string;
  billingInterval: BillingInterval | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  endedAt: string | null;
}

/** Statuses that keep Monitor on, matching subscription_grants_access() in the database. */
export function subscriptionGrantsAccess(summary: SubscriptionSummary | null): boolean {
  return summary !== null && ['active', 'trialing', 'past_due'].includes(summary.status);
}

/**
 * Statuses Stripe still bills or can recover, matching OPEN_SUBSCRIPTION_STATUSES
 * in billing-session: a new Checkout is refused, so these go to the Portal.
 */
export function subscriptionIsOpen(summary: SubscriptionSummary | null): boolean {
  return summary !== null && ['incomplete', 'trialing', 'active', 'past_due', 'unpaid', 'paused'].includes(summary.status);
}

/** The plan ended or stopped for failed payments: Monitor is off and its history stays readable. */
export function subscriptionLapsed(summary: SubscriptionSummary | null): boolean {
  return summary !== null && ['canceled', 'unpaid', 'incomplete_expired'].includes(summary.status);
}

interface SubscriptionRow {
  status: string;
  billing_interval: string | null;
  cancel_at_period_end: boolean | null;
  current_period_end: string | null;
  ended_at: string | null;
}

function toSummary(row: SubscriptionRow): SubscriptionSummary {
  return {
    status: row.status,
    billingInterval: row.billing_interval === 'month' || row.billing_interval === 'year' ? row.billing_interval : null,
    cancelAtPeriodEnd: row.cancel_at_period_end === true,
    currentPeriodEnd: row.current_period_end ?? null,
    endedAt: row.ended_at ?? null,
  };
}

/**
 * The account's Monitor subscription: the one giving access if any, otherwise
 * the most recently changed. A late event for an old, ended subscription also
 * touches its row, so recency alone could hide a newer active plan. RLS limits
 * rows to the owner.
 */
export async function fetchMySubscription(userId: string): Promise<SubscriptionSummary | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('status, billing_interval, cancel_at_period_end, current_period_end, ended_at')
    .eq('user_id', userId)
    .eq('plan', 'monitor')
    .order('updated_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  const summaries = ((data ?? []) as SubscriptionRow[]).map(toSummary);
  return summaries.find(subscriptionGrantsAccess) ?? summaries[0] ?? null;
}
