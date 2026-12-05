import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createRequestId } from '../_shared/http.ts';
import { getSupabaseKey } from '../_shared/supabase-keys.ts';
import { verifyStripeSignature } from './signature.ts';
import { fetchSubscription } from './stripe-api.ts';
import { eventTarget, toStoredSubscription, type StoredSubscription } from './subscription.ts';
import { withErrorReporting } from '../_shared/error-reporting.ts';

// Stripe calls this for checkout, subscription and invoice events (sandbox
// first). It is the only writer of billing data: see
// supabase/migrations/20261202120000_billing_subscriptions.sql.
// A 2xx tells Stripe the event is done; anything else makes Stripe retry it.

function json(body: Record<string, unknown>, status: number, requestId: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Request-ID': requestId },
  });
}

Deno.serve(withErrorReporting('stripe-webhook', async (req: Request) => {
  const requestId = createRequestId();
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, requestId);

  const rawBody = await req.text();
  const verified = await verifyStripeSignature(
    rawBody,
    req.headers.get('stripe-signature'),
    Deno.env.get('STRIPE_WEBHOOK_SECRET'),
  );
  if (!verified.ok) {
    console.warn({ event: 'stripe_webhook_rejected', requestId, reason: verified.reason });
    return json({ error: verified.reason === 'missing_secret' ? 'Unavailable' : 'Bad signature' },
      verified.reason === 'missing_secret' ? 503 : 400, requestId);
  }

  let event: { id?: unknown; type?: unknown };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ error: 'Bad payload' }, 400, requestId);
  }
  const eventId = typeof event.id === 'string' ? event.id : '';
  const eventType = typeof event.type === 'string' ? event.type : '';
  if (!/^evt_[A-Za-z0-9]+$/.test(eventId) || !eventType) return json({ error: 'Bad payload' }, 400, requestId);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = getSupabaseKey('SUPABASE_SECRET_KEYS');
  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')?.trim();
  if (!supabaseUrl || !serviceKey || !stripeKey) {
    console.error({ event: 'stripe_webhook_configuration_error', requestId, stripeKey: Boolean(stripeKey) });
    return json({ error: 'Unavailable' }, 503, requestId);
  }

  let stored: StoredSubscription | null = null;
  const target = eventTarget(event);
  if (target.subscriptionId) {
    const fetched = await fetchSubscription(target.subscriptionId, stripeKey);
    if (!fetched.ok && fetched.retry) {
      console.error({ event: 'stripe_webhook_fetch_failed', requestId, eventId, code: fetched.code });
      return json({ error: 'Stripe unavailable' }, 502, requestId);
    }
    if (fetched.ok) stored = toStoredSubscription(fetched.subscription, target.userIdHint);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.rpc('stripe_apply_event', {
    p_event_id: eventId,
    p_event_type: eventType,
    p_subscription: stored,
  });
  if (error) {
    console.error({ event: 'stripe_webhook_apply_failed', requestId, eventId, code: error.code });
    return json({ error: 'Not applied' }, 500, requestId);
  }

  const outcome = typeof data === 'string' ? data : 'unknown';
  if (outcome === 'unmatched' || outcome === 'conflict') {
    console.warn({ event: 'stripe_webhook_needs_review', requestId, eventId, eventType, outcome });
  } else {
    console.info({ event: 'stripe_webhook_done', requestId, eventId, eventType, outcome });
  }
  return json({ received: true, outcome }, 200, requestId);
}));
