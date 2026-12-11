// The confirmation email for a deleted account, queued in public.email_outbox
// and sent by the send-alerts function. Spec: docs/specs/account-deletion/SPEC.md
//
// The row is written before the auth user is deleted, while the address is
// still known, but held (not_before = infinity) so the worker cannot send it
// yet. Once the user is gone it is released; if the delete fails it is dropped,
// so nobody is told an account was deleted when it was not. The row has no
// user_id (email_outbox.user_id cascades from auth.users), and the payload
// holds no personal data beyond the recipient address.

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
  insert(row: HeldEmailRow): Promise<{ id: string | null; error: { code?: string } | null }>;
  release(id: string, notBefore: string): Promise<{ error: { code?: string } | null }>;
  remove(id: string): Promise<{ error: { code?: string } | null }>;
}

export type HoldResult =
  | { ok: true; id: string }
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

/**
 * Queues the email, held. An account without an email address (none today,
 * but auth allows it) is deleted without one. A database error stops the
 * deletion so a retry can queue it.
 */
export async function holdConfirmationEmail(
  outbox: OutboxApi,
  email: string | null | undefined,
  planCancelled: boolean,
  now: Date = new Date(),
): Promise<HoldResult> {
  const to = recipientAddress(email);
  if (!to) return { ok: true, id: null, reason: 'no_email' };
  const { id, error } = await outbox.insert({
    user_id: null,
    kind: ACCOUNT_DELETED_KIND,
    to_email: to,
    payload: accountDeletedPayload(planCancelled, now),
    not_before: 'infinity',
  });
  if (error || !id) return { ok: false, code: error?.code ?? 'no_row' };
  return { ok: true, id };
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

/** The deletion failed: the email must never go out. */
export async function dropConfirmationEmail(outbox: OutboxApi, id: string): Promise<boolean> {
  const { error } = await outbox.remove(id);
  return !error;
}
