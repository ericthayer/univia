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

/** The account's most recently changed Monitor subscription, or null. RLS limits rows to the owner. */
export async function fetchMySubscription(userId: string): Promise<SubscriptionSummary | null> {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('status, billing_interval, cancel_at_period_end, current_period_end, ended_at')
    .eq('user_id', userId)
    .eq('plan', 'monitor')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    status: data.status,
    billingInterval: data.billing_interval === 'month' || data.billing_interval === 'year' ? data.billing_interval : null,
    cancelAtPeriodEnd: data.cancel_at_period_end === true,
    currentPeriodEnd: data.current_period_end ?? null,
    endedAt: data.ended_at ?? null,
  };
}
