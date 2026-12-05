import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { authenticateRequest } from '../_shared/auth.ts';
import { createRequestId, getAllowedOrigins, getCorsHeaders, jsonResponse } from '../_shared/http.ts';
import { isLiveKey } from '../_shared/stripe.ts';
import { getSupabaseKey } from '../_shared/supabase-keys.ts';
import {
  type AccountFacts,
  type BillingRefusal,
  checkoutRefusal,
  OPEN_SUBSCRIPTION_STATUSES,
  parseBillingRequest,
  portalRefusal,
  REFUSAL_STATUS,
  returnBase,
} from './decision.ts';
import { createCheckoutSession, createCustomer, createPortalSession, expireOpenCheckouts, findMonitorPrice } from './stripe-calls.ts';
import { withErrorReporting } from '../_shared/error-reporting.ts';

// Sends a signed-in account to Stripe: Checkout to buy Monitor, or the Customer
// Portal to manage it. It returns a Stripe URL and changes no access; only the
// stripe-webhook function does that, once Stripe confirms the payment.
//
// POST { action: 'checkout', interval?: 'month' | 'year' } or { action: 'portal' }
// 200 { url } | 4xx { error: <BillingRefusal> } | 503 { error: 'unavailable' }

Deno.serve(withErrorReporting('billing-session', async (req: Request) => {
  const requestId = createRequestId();
  const allowedOrigins = getAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
  const reply = (body: Record<string, unknown>, status: number) => jsonResponse(req, body, status, allowedOrigins, requestId);

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: getCorsHeaders(req, allowedOrigins, requestId) });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  const auth = await authenticateRequest(req);
  if (!auth) return reply({ error: 'unauthorized' }, 401);

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    // Not JSON: refused as a bad request below.
  }
  const request = parseBillingRequest(body);
  if (!request) return reply({ error: 'bad_request' }, 400);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = getSupabaseKey('SUPABASE_SECRET_KEYS');
  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')?.trim();
  if (!supabaseUrl || !serviceKey || !stripeKey) {
    console.error({ event: 'billing_session_configuration_error', requestId, stripeKey: Boolean(stripeKey) });
    return reply({ error: 'unavailable' }, 503);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const userId = auth.user.id;
  const refuse = (refusal: BillingRefusal) => {
    console.info({ event: 'billing_session_refused', requestId, action: request.action, refusal });
    return reply({ error: refusal }, REFUSAL_STATUS[refusal]);
  };
  const fail = (step: string, code?: string) => {
    console.error({ event: 'billing_session_failed', requestId, action: request.action, step, code });
    return reply({ error: 'unavailable' }, 503);
  };

  const [profileRead, customerRead] = await Promise.all([
    admin.from('user_profiles').select('is_admin, status').eq('id', userId).maybeSingle(),
    admin.from('billing_customers').select('stripe_customer_id').eq('user_id', userId).maybeSingle(),
  ]);
  if (profileRead.error || customerRead.error) return fail('read_account');

  const account: AccountFacts = {
    isAnonymous: auth.user.is_anonymous === true,
    accountActive: profileRead.data?.status === 'active',
    isAdmin: profileRead.data?.is_admin === true,
  };
  const existingCustomer: string | null = customerRead.data?.stripe_customer_id ?? null;
  const base = returnBase(req.headers.get('Origin'), allowedOrigins, Deno.env.get('APP_URL')?.trim() || 'https://univia.help');

  if (request.action === 'portal') {
    const refusal = portalRefusal({ ...account, hasBillingAccount: existingCustomer !== null });
    if (refusal || !existingCustomer) return refuse(refusal ?? 'no_billing_account');
    const portal = await createPortalSession(existingCustomer, base, stripeKey);
    if (!portal.ok) return fail('portal', portal.code);
    console.info({ event: 'billing_session_created', requestId, action: 'portal' });
    return reply({ url: portal.value }, 200);
  }

  const [openRead, programRead] = await Promise.all([
    admin.from('subscriptions').select('id').eq('user_id', userId).in('status', [...OPEN_SUBSCRIPTION_STATUSES]).limit(1),
    admin.rpc('active_program_for', { p_user_id: userId }),
  ]);
  if (openRead.error || programRead.error) return fail('read_plans');

  const refusal = checkoutRefusal({
    ...account,
    liveMode: isLiveKey(stripeKey),
    hasOpenSubscription: (openRead.data ?? []).length > 0,
    hasFreeProgram: programRead.data !== null,
  });
  if (refusal) return refuse(refusal);

  const price = await findMonitorPrice(request.interval, stripeKey);
  if (!price.ok) return fail('price', price.code);

  const customerId = existingCustomer ?? await linkNewCustomer(admin, userId, auth.user.email ?? null, stripeKey);
  if (!customerId) return fail('customer');

  const expired = await expireOpenCheckouts(customerId, stripeKey);
  if (!expired.ok) return fail('expire_checkouts', expired.code);

  const checkout = await createCheckoutSession({ userId, customerId, priceId: price.value, base }, stripeKey);
  if (!checkout.ok) return fail('checkout', checkout.code);

  console.info({ event: 'billing_session_created', requestId, action: 'checkout', interval: request.interval });
  return reply({ url: checkout.value }, 200);
}));

/**
 * Creates the Stripe customer and records it. If a parallel request (or the
 * webhook) recorded one first, that one wins, so an account has one customer.
 */
async function linkNewCustomer(
  admin: SupabaseClient,
  userId: string,
  email: string | null,
  stripeKey: string,
): Promise<string | null> {
  const created = await createCustomer(userId, email, stripeKey);
  if (!created.ok) return null;

  const { error: insertError } = await admin
    .from('billing_customers')
    .upsert({ user_id: userId, stripe_customer_id: created.value }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (insertError) return null;

  const { data, error } = await admin.from('billing_customers').select('stripe_customer_id').eq('user_id', userId).maybeSingle();
  return error ? null : data?.stripe_customer_id ?? null;
}
