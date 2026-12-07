// What an account deletion request may do. Pure, so the rules are unit tested
// apart from Stripe, Storage and the database.

/** The word the person types to confirm. The server checks it too. */
export const CONFIRM_WORD = 'DELETE';

export type DeletionRefusal = 'bad_request' | 'sign_in_required' | 'admin_account';

export const REFUSAL_STATUS: Readonly<Record<DeletionRefusal, number>> = {
  bad_request: 400,
  sign_in_required: 403,
  admin_account: 409,
};

export interface DeletionFacts {
  isAnonymous: boolean;
  isAdmin: boolean;
}

/** True only for `{ confirm: "DELETE" }`, so a stray call cannot delete an account. */
export function isConfirmedRequest(body: unknown): boolean {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return false;
  return (body as Record<string, unknown>).confirm === CONFIRM_WORD;
}

/**
 * Guests have no account to delete. Admins are refused so the app can never
 * lose its last administrator: remove admin access first.
 */
export function deletionRefusal(facts: DeletionFacts): DeletionRefusal | null {
  if (facts.isAnonymous) return 'sign_in_required';
  if (facts.isAdmin) return 'admin_account';
  return null;
}
