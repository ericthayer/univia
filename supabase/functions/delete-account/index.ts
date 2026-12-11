import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { authenticateRequest } from '../_shared/auth.ts';
import { createRequestId, getAllowedOrigins, getCorsHeaders, jsonResponse } from '../_shared/http.ts';
import { getSupabaseKey } from '../_shared/supabase-keys.ts';
import { deleteStripeCustomer, removeUserFiles } from './cleanup.ts';
import {
  type AccountDeletedPayload,
  holdConfirmationEmail,
  type OutboxApi,
  releaseConfirmationEmail,
  settleFailedAttempt,
} from './confirmation.ts';
import { type DeletionRefusal, deletionRefusal, isConfirmedRequest, REFUSAL_STATUS } from './decision.ts';
import { withErrorReporting } from '../_shared/error-reporting.ts';

// Permanently deletes the signed-in account. Spec: docs/specs/account-deletion/SPEC.md
//
// POST { confirm: "DELETE" }
// 200 { deleted: true } | 4xx { error: <DeletionRefusal> } | 401 | 503 { error: 'unavailable' }
//
// Order matters, and each step stops the request on failure so a retry resumes:
// the confirmation email (queued held, while the address is known, and before
// Stripe so a retry still knows a plan was cancelled), then the Stripe
// customer, then Storage files, then the auth user (every user table cascades
// from auth.users), then the email is released.

const LETTER_BUCKET = 'demand-letters';

Deno.serve(withErrorReporting('delete-account', async (req: Request) => {
  const requestId = createRequestId();
  const allowedOrigins = getAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
  const reply = (body: Record<string, unknown>, status: number) => jsonResponse(req, body, status, allowedOrigins, requestId);

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: getCorsHeaders(req, allowedOrigins, requestId) });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  const auth = await authenticateRequest(req);
  if (!auth) return reply({ error: 'unauthorized' }, 401);

  const refuse = (refusal: DeletionRefusal) => {
    console.info({ event: 'delete_account_refused', requestId, refusal });
    return reply({ error: refusal }, REFUSAL_STATUS[refusal]);
  };

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    // Not JSON: refused below.
  }
  if (!isConfirmedRequest(body)) return refuse('bad_request');

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = getSupabaseKey('SUPABASE_SECRET_KEYS');
  if (!supabaseUrl || !serviceKey) {
    console.error({ event: 'delete_account_configuration_error', requestId });
    return reply({ error: 'unavailable' }, 503);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const userId = auth.user.id;
  const fail = (step: string, code?: string) => {
    console.error({ event: 'delete_account_failed', requestId, userId, step, code });
    return reply({ error: 'unavailable' }, 503);
  };

  const [profileRead, customerRead, openRead] = await Promise.all([
    admin.from('user_profiles').select('is_admin').eq('id', userId).maybeSingle(),
    admin.from('billing_customers').select('stripe_customer_id').eq('user_id', userId).maybeSingle(),
    admin.from('subscriptions').select('id').eq('user_id', userId)
      .in('status', ['incomplete', 'trialing', 'active', 'past_due', 'unpaid', 'paused']).limit(1),
  ]);
  if (profileRead.error || customerRead.error || openRead.error) return fail('read_account');

  const refusal = deletionRefusal({
    isAnonymous: auth.user.is_anonymous === true,
    isAdmin: profileRead.data?.is_admin === true,
  });
  if (refusal) return refuse(refusal);

  // 1. Confirmation email: queued held while the address is still known, and
  // before Stripe, so plan_cancelled survives a failed attempt (the Stripe
  // webhook may mark the plan canceled before a retry). A retry reuses the held
  // row. The row has no user_id, so it does not cascade away with the account.
  const outbox: OutboxApi = {
    findHeld: async (toEmail) => {
      const { data, error } = await admin.from('email_outbox').select('id, payload')
        .eq('kind', 'account_deleted').eq('to_email', toEmail).eq('status', 'pending').eq('not_before', 'infinity')
        .order('created_at', { ascending: false }).limit(5);
      return { rows: (data ?? []) as Array<{ id: string; payload: unknown }>, error };
    },
    setPayload: async (id, payload: AccountDeletedPayload) => admin.from('email_outbox').update({ payload }).eq('id', id),
    insert: async (row) => {
      const { data, error } = await admin.from('email_outbox').insert(row).select('id').single();
      return { id: (data as { id?: string } | null)?.id ?? null, error };
    },
    release: async (id, notBefore) => admin.from('email_outbox').update({ not_before: notBefore }).eq('id', id),
    remove: async (id) => admin.from('email_outbox').delete().eq('id', id),
  };
  const hadOpenSubscription = (openRead.data ?? []).length > 0;
  const held = await holdConfirmationEmail(outbox, auth.user.email, hadOpenSubscription);
  if (!held.ok) return fail('queue_email', held.code);
  const heldId = held.id;
  // Every later failure goes through here: the held row is kept (never sent)
  // when it says a plan was cancelled, otherwise dropped.
  const failHeld = async (step: string, code?: string) => {
    if (held.id !== null && !(await settleFailedAttempt(outbox, { id: held.id, planCancelled: held.planCancelled }))) {
      console.error({ event: 'delete_account_email_drop_failed', requestId, userId, outboxId: held.id });
    }
    return fail(step, code);
  };

  // 2. Stripe: deleting the customer cancels its subscriptions immediately.
  const customerId: string | null = customerRead.data?.stripe_customer_id ?? null;
  let stripeCustomerDeleted = false;
  if (customerId) {
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')?.trim();
    if (!stripeKey) return failHeld('stripe_config');
    const stripe = await deleteStripeCustomer(customerId, stripeKey);
    if (!stripe.ok) return failHeld('stripe', stripe.code);
    stripeCustomerDeleted = stripe.count > 0;
  }

  // 3. Storage: an auth user who still owns objects cannot be deleted.
  const files = await removeUserFiles(admin.storage.from(LETTER_BUCKET), userId);
  if (!files.ok) return failHeld('storage', files.code);

  // 3b. A billing-session request running alongside this one may have linked a
  // new Stripe customer since the first read. Re-check right before the auth
  // delete; after it, billing-session can no longer link one (the FK fails
  // before any Checkout is created).
  const recheck = await admin.from('billing_customers').select('stripe_customer_id').eq('user_id', userId).maybeSingle();
  if (recheck.error) return failHeld('recheck_billing');
  const lateCustomer: string | null = recheck.data?.stripe_customer_id ?? null;
  if (lateCustomer && lateCustomer !== customerId) {
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')?.trim();
    if (!stripeKey) return failHeld('stripe_config');
    const late = await deleteStripeCustomer(lateCustomer, stripeKey);
    if (!late.ok) return failHeld('stripe_late', late.code);
    stripeCustomerDeleted = stripeCustomerDeleted || late.count > 0;
  }

  // 4. Auth: hard delete; every user table cascades from auth.users.
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return failHeld('auth', deleteError.code ?? deleteError.name);

  // 5. Release the email (best effort: the account is already gone).
  if (heldId && !(await releaseConfirmationEmail(outbox, heldId))) {
    console.error({ event: 'delete_account_email_release_failed', requestId, userId, outboxId: heldId });
  }

  // 6. Log (best effort: the account is already gone). Account id only, no email.
  const { error: logError } = await admin.from('account_deletions').insert({
    user_id: userId,
    had_open_subscription: held.id !== null ? held.planCancelled : hadOpenSubscription,
    stripe_customer_deleted: stripeCustomerDeleted,
    files_removed: files.count,
  });
  if (logError) console.warn({ event: 'delete_account_log_failed', requestId, userId, code: logError.code });

  console.info({
    event: 'delete_account_done', requestId, userId, filesRemoved: files.count, stripeCustomerDeleted,
    emailQueued: heldId !== null,
  });
  return reply({ deleted: true }, 200);
}));
