import { ensureSession } from './session';
import { supabase } from './supabaseClient';
import { getSupabaseFunctionHeaders, getSupabaseFunctionUrl } from './supabaseFunctions';

const DELETE_ACCOUNT_FUNCTION = 'delete-account';

/** The word the person types to confirm. delete-account checks it too. */
export const DELETE_CONFIRM_WORD = 'DELETE';

export type DeleteAccountErrorCode = 'sign_in_required' | 'admin_account' | 'unavailable';

export class DeleteAccountError extends Error {
  readonly code: DeleteAccountErrorCode;

  constructor(code: DeleteAccountErrorCode) {
    super(code);
    this.name = 'DeleteAccountError';
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Permanently deletes the signed-in account: Stripe customer (which cancels
 * Monitor at once), uploaded letter files, then every row the account owns.
 * See docs/specs/account-deletion/SPEC.md.
 */
export async function deleteMyAccount(): Promise<void> {
  const session = await ensureSession({ allowAnonymous: false });
  if (!session) throw new DeleteAccountError('sign_in_required');

  let response: Response;
  try {
    response = await fetch(getSupabaseFunctionUrl(DELETE_ACCOUNT_FUNCTION), {
      method: 'POST',
      headers: getSupabaseFunctionHeaders(session.access_token),
      body: JSON.stringify({ confirm: DELETE_CONFIRM_WORD }),
    });
  } catch {
    throw new DeleteAccountError('unavailable');
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Treated as unavailable below.
  }

  if (response.ok && isRecord(payload) && payload.deleted === true) return;
  if (response.status === 401) throw new DeleteAccountError('sign_in_required');
  const error = isRecord(payload) ? payload.error : null;
  if (error === 'sign_in_required' || error === 'admin_account') throw new DeleteAccountError(error);
  throw new DeleteAccountError('unavailable');
}

/**
 * Clears the deleted account's session from this browser only. A global
 * sign-out would ask the server about a user that no longer exists.
 */
export async function clearDeletedSession(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
}

export function describeDeleteAccountError(code: DeleteAccountErrorCode): string {
  switch (code) {
    case 'admin_account':
      return 'Administrator accounts can’t be deleted here. Remove your admin access in Admin Settings first, then try again.';
    case 'sign_in_required':
      return 'Your session has expired. Sign in again, then delete your account.';
    default:
      return 'We couldn’t finish deleting your account. Try again in a few minutes.';
  }
}
