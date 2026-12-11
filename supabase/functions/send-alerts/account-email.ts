// Builds the confirmation sent after a self-serve account deletion
// (docs/specs/account-deletion/SPEC.md). Queued by delete-account with no
// user id and no personal data beyond the recipient address. Pure, so it is
// tested without a network.

import { type ProgramEmail, renderSimpleEmail } from './program-email.ts';

export const ACCOUNT_DELETED_TYPE = 'account_deleted';

export interface AccountDeletedPayload {
  type: typeof ACCOUNT_DELETED_TYPE;
  plan_cancelled: boolean;
  deleted_at: string | null;
}

/** True when the outbox payload is an account deletion confirmation. */
export function isAccountPayload(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && (value as { type?: unknown }).type === ACCOUNT_DELETED_TYPE);
}

/** Narrows the RPC's payload; returns null if it is not shaped as expected. */
export function parseAccountPayload(value: unknown): AccountDeletedPayload | null {
  if (!isAccountPayload(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.plan_cancelled !== 'boolean') return null;
  return {
    type: ACCOUNT_DELETED_TYPE,
    plan_cancelled: raw.plan_cancelled,
    deleted_at: typeof raw.deleted_at === 'string' ? raw.deleted_at : null,
  };
}

function formatDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

export function buildAccountDeletedEmail(payload: AccountDeletedPayload, appUrl: string): ProgramEmail {
  const on = formatDate(payload.deleted_at);
  return renderSimpleEmail({
    subject: 'Your Univia account was deleted',
    paragraphs: [
      `The Univia account for this email address was permanently deleted${on ? ` on ${on}` : ''}, as you asked.`,
      'Its uploaded letters and files, analyses, audits, monitored sites and scan history were deleted with it. They cannot be recovered.',
      ...(payload.plan_cancelled
        ? ['Your paid plan was cancelled and will not renew. Saved payment details were removed. Past invoices are kept by our payment provider for bookkeeping.']
        : []),
      `You can create a new account at any time at ${appUrl}.`,
    ],
    action: null,
    footer: 'If you did not delete your account, reply to this email right away.',
  });
}
