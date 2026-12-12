// The confirmation email for a deleted account, queued in public.email_outbox
// and sent by the send-alerts function. Spec: docs/specs/account-deletion/SPEC.md
//
// The row is written before anything is deleted (before Stripe), while the
// address is still known, but held (not_before = infinity) so the worker cannot
// send it yet. Once the user is gone it is released. A held row is never sent,
// so nobody is told an account was deleted when it was not.
//
// The row also remembers plan_cancelled across a failed attempt: once Stripe
// has deleted the customer, its subscription.deleted webhook can mark the plan
// canceled before the user retries, and the retry's "open subscription" read
// is then empty. A retry therefore reuses the held row for the same address and
// keeps plan_cancelled if either attempt saw an open plan. A failed attempt
// keeps the row when plan_cancelled is true and drops it otherwise (nothing to
// remember). The row has no user_id (email_outbox.user_id cascades from
// auth.users), and the payload holds no personal data beyond the address.

export const ACCOUNT_DELETED_KIND = 'account_deleted';

/** Matches send-alerts/account-email.ts. */
export interface AccountDeletedPayload {
  type: typeof ACCOUNT_DELETED_KIND;
  plan_cancelled: boolean;
  deleted_at: string;
}

export interface HeldEmailRow {
  user_id: null;
  kind: typeof ACCOUNT_DELETED_KIND;
  to_email: string;
  payload: AccountDeletedPayload;
  not_before: 'infinity';
}

/** The slice of email_outbox access these steps use. Adapted in index.ts. */
export interface OutboxApi {
  /** Held (not yet released) account_deleted rows for this address. */
  findHeld(toEmail: string): Promise<{ rows: Array<{ id: string; payload: unknown }>; error: { code?: string } | null }>;
  setPayload(id: string, payload: AccountDeletedPayload): Promise<{ error: { code?: string } | null }>;
  insert(row: HeldEmailRow): Promise<{ id: string | null; error: { code?: string } | null }>;
  release(id: string, notBefore: string): Promise<{ error: { code?: string } | null }>;
  remove(id: string): Promise<{ error: { code?: string } | null }>;
}

export type HoldResult =
  | { ok: true; id: string; planCancelled: boolean }
  | { ok: true; id: null; reason: 'no_email' }
  | { ok: false; code: string };

/** The address to write to, or null when the account has no usable one. */
export function recipientAddress(email: string | null | undefined): string | null {
  const value = email?.trim() ?? '';
  if (value.length < 3 || value.length > 320 || !/^[^\s@]+@[^\s@]+$/.test(value)) return null;
  return value;
}

export function accountDeletedPayload(planCancelled: boolean, now: Date): AccountDeletedPayload {
  return { type: ACCOUNT_DELETED_KIND, plan_cancelled: planCancelled, deleted_at: now.toISOString() };
}

function heldPlanCancelled(payload: unknown): boolean {
  return typeof payload === 'object' && payload !== null
    && (payload as { plan_cancelled?: unknown }).plan_cancelled === true;
}

/**
 * Queues the email, held, or reuses the row a failed earlier attempt left for
 * this address (plan_cancelled is ORed, so a plan this flow already cancelled
 * stays in the email). An account without an email address (none today, but
 * auth allows it) is deleted without one. A database error stops the deletion
 * so a retry can queue it.
 */
export async function holdConfirmationEmail(
  outbox: OutboxApi,
  email: string | null | undefined,
  planCancelled: boolean,
  now: Date = new Date(),
): Promise<HoldResult> {
  const to = recipientAddress(email);
  if (!to) return { ok: true, id: null, reason: 'no_email' };

  const held = await outbox.findHeld(to);
  if (held.error) return { ok: false, code: held.error.code ?? 'find_failed' };
  const existing = held.rows[0];
  if (existing) {
    const keep = planCancelled || held.rows.some((row) => heldPlanCancelled(row.payload));
    const { error } = await outbox.setPayload(existing.id, accountDeletedPayload(keep, now));
    if (error) return { ok: false, code: error.code ?? 'update_failed' };
    return { ok: true, id: existing.id, planCancelled: keep };
  }

  const { id, error } = await outbox.insert({
    user_id: null,
    kind: ACCOUNT_DELETED_KIND,
    to_email: to,
    payload: accountDeletedPayload(planCancelled, now),
    not_before: 'infinity',
  });
  if (error || !id) return { ok: false, code: error?.code ?? 'no_row' };
  return { ok: true, id, planCancelled };
}

/**
 * After the auth user is gone: lets the worker send it now. Tried twice, since
 * the account cannot be deleted again to retry.
 */
export async function releaseConfirmationEmail(outbox: OutboxApi, id: string, now: Date = new Date()): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { error } = await outbox.release(id, now.toISOString());
    if (!error) return true;
  }
  return false;
}

/**
 * The deletion failed after the row was held. It stays held (never sent) when
 * it says a plan was cancelled, so a retry still says so; otherwise it is
 * dropped. Returns false if a drop was needed and failed.
 */
export async function settleFailedAttempt(
  outbox: OutboxApi,
  held: { id: string; planCancelled: boolean },
): Promise<boolean> {
  if (held.planCancelled) return true;
  const { error } = await outbox.remove(held.id);
  return !error;
}
