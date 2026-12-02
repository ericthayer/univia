// What a billing request may do. Pure, so the rules are unit tested apart from
// Stripe and the database.

export type BillingAction = 'checkout' | 'portal';
export type BillingInterval = 'month' | 'year';

export interface BillingRequest {
  action: BillingAction;
  interval: BillingInterval;
}

export type BillingRefusal =
  | 'sign_in_required'
  | 'account_inactive'
  | 'not_on_sale'
  | 'already_subscribed'
  | 'has_free_plan'
  | 'no_billing_account';

export const REFUSAL_STATUS: Readonly<Record<BillingRefusal, number>> = {
  sign_in_required: 403,
  account_inactive: 403,
  not_on_sale: 403,
  already_subscribed: 409,
  has_free_plan: 409,
  no_billing_account: 404,
};

/**
 * Subscriptions that still belong to the customer. A new Checkout would make a
 * second, separately billed subscription, so these send people to the Portal.
 * 'incomplete' counts: paying its first invoice within 23 hours activates it.
 */
export const OPEN_SUBSCRIPTION_STATUSES: readonly string[] = ['incomplete', 'trialing', 'active', 'past_due', 'unpaid', 'paused'];

export const LOOKUP_KEY: Readonly<Record<BillingInterval, string>> = {
  month: 'monitor_monthly',
  year: 'monitor_yearly',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Yearly unless monthly is asked for: the plan's default (Stripe Decision 2). */
export function parseBillingRequest(body: unknown): BillingRequest | null {
  if (!isRecord(body)) return null;
  if (body.action !== 'checkout' && body.action !== 'portal') return null;
  if (body.interval !== undefined && body.interval !== 'month' && body.interval !== 'year') return null;
  return { action: body.action, interval: body.interval === 'month' ? 'month' : 'year' };
}

export interface AccountFacts {
  isAnonymous: boolean;
  /** user_profiles.status is 'active'. */
  accountActive: boolean;
  isAdmin: boolean;
}

export interface CheckoutFacts extends AccountFacts {
  /** A live-mode key. In test mode only admins can start Checkout. */
  liveMode: boolean;
  hasOpenSubscription: boolean;
  hasFreeProgram: boolean;
}

function accountRefusal(facts: AccountFacts): BillingRefusal | null {
  if (facts.isAnonymous) return 'sign_in_required';
  if (!facts.accountActive) return 'account_inactive';
  return null;
}

export function checkoutRefusal(facts: CheckoutFacts): BillingRefusal | null {
  return accountRefusal(facts)
    ?? (!facts.liveMode && !facts.isAdmin ? 'not_on_sale' : null)
    ?? (facts.hasOpenSubscription ? 'already_subscribed' : null)
    ?? (facts.hasFreeProgram ? 'has_free_plan' : null);
}

/**
 * The Portal stays open to an inactive account that still has billing: it is
 * where an existing plan is cancelled or its card fixed. Only buying needs an active account.
 */
export function portalRefusal(facts: Pick<AccountFacts, 'isAnonymous'> & { hasBillingAccount: boolean }): BillingRefusal | null {
  if (facts.isAnonymous) return 'sign_in_required';
  return facts.hasBillingAccount ? null : 'no_billing_account';
}

/**
 * Where Stripe sends people back to: the page's own origin when it is an
 * allowed one (local development, previews), otherwise the app's URL.
 */
export function returnBase(origin: string | null, allowedOrigins: ReadonlySet<string>, appUrl: string): string {
  if (origin && allowedOrigins.has(origin)) return origin;
  return appUrl.replace(/\/+$/, '');
}
