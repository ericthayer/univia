import { supabase } from './supabaseClient';
import { getSupabaseFunctionHeaders, getSupabaseFunctionUrl } from './supabaseFunctions';
import type { ProgramTrack } from '../config/tierConfig';

/**
 * Free Education and Nonprofit & School plans. Every write is a SECURITY
 * DEFINER function (supabase/migrations/20261129200000_free_programs.sql);
 * browsers never read program_applications directly.
 */

export type ProgramResult<T> = { ok: true; value: T } | { ok: false; message: string };

export type ApplicationStatus =
  | 'awaiting_email'
  | 'pending_review'
  | 'approved'
  | 'declined'
  | 'expired'
  | 'revoked'
  | 'withdrawn'
  | 'superseded';

export type OrgType = 'nonprofit' | 'school';

export interface ProgramMembership {
  track: ProgramTrack;
  org_name: string;
  approved_at: string;
  expires_at: string;
  site_limit: number;
  renewal_open: boolean;
}

export interface OpenApplication {
  track: ProgramTrack;
  org_type: OrgType | null;
  org_name: string;
  status: 'awaiting_email' | 'pending_review';
  school_email: string | null;
  created_at: string;
}

export interface ClosedApplication {
  track: ProgramTrack;
  org_name: string;
  status: 'declined' | 'revoked' | 'expired';
  decision_note: string | null;
  closed_at: string;
  /** The membership's end date. Missing until 20261211120000_program_status_end_date is applied. */
  expires_at?: string | null;
}

export interface ProgramStatus {
  membership: ProgramMembership | null;
  application: OpenApplication | null;
  last_closed: ClosedApplication | null;
}

export interface EducatorApplication {
  schoolEmail: string;
  schoolName: string;
  schoolWebsite: string;
  role: string;
}

export interface OrganizationApplication {
  orgType: OrgType;
  orgName: string;
  website: string;
  ein: string;
  role: string;
  note: string;
}

export type AdminFilter = 'pending' | 'active' | 'closed' | 'all';

export interface AdminApplication {
  id: string;
  user_id: string;
  account_email: string;
  account_name: string | null;
  track: ProgramTrack;
  org_type: OrgType | null;
  org_name: string;
  website: string | null;
  ein: string | null;
  applicant_role: string;
  school_email: string | null;
  note: string | null;
  status: ApplicationStatus;
  email_verified_at: string | null;
  academic_domain: boolean;
  domain_matches_website: boolean;
  created_at: string;
  decided_at: string | null;
  decision_note: string | null;
  expires_at: string | null;
}

export type ConfirmResult = 'approved' | 'pending_review' | 'expired' | 'email_in_use' | 'invalid';

const ERROR_MESSAGES: Record<string, string> = {
  NOT_SIGNED_IN: 'Sign in to a Univia account to apply.',
  ALREADY_ACTIVE: 'Your free plan is active. Renewal opens 30 days before it ends.',
  ALREADY_PENDING: 'You already have an application waiting for review.',
  INVALID_EMAIL: 'Enter a valid school email address.',
  WEBSITE_REQUIRED: 'This address is not a school domain we recognize. Add your school’s website so we can review it.',
  EMAIL_IN_USE: 'That school email is already used by another Univia account.',
  RATE_LIMIT: 'You can send 5 confirmation emails a day. Check your inbox and spam folder, or try again tomorrow.',
  SUBMIT_LIMIT: 'You can submit 3 applications a day. Try again tomorrow, or reply to any Univia email for help.',
  INVALID_EIN: 'Enter the 9-digit EIN, like 12-3456789.',
  INVALID_INPUT: 'Check the highlighted fields and try again.',
  INVALID_STATE: 'This application changed since the page loaded. Refresh and try again.',
  NOT_ALLOWED: 'Only admins can do this.',
};

export function programErrorMessage(error: { message?: string } | null | undefined): string {
  const message = error?.message ?? '';
  const code = Object.keys(ERROR_MESSAGES).find((key) => message.includes(key));
  return code ? ERROR_MESSAGES[code] : 'Something went wrong. Please try again.';
}

async function call<T>(
  promise: PromiseLike<{ data: unknown; error: { message?: string } | null }>,
  map: (data: unknown) => T,
): Promise<ProgramResult<T>> {
  const { data, error } = await promise;
  if (error) return { ok: false, message: programErrorMessage(error) };
  return { ok: true, value: map(data) };
}

const EMPTY_STATUS: ProgramStatus = { membership: null, application: null, last_closed: null };

export function getProgramStatus(): Promise<ProgramResult<ProgramStatus>> {
  return call(supabase.rpc('my_program_status'), (data) => ({ ...EMPTY_STATUS, ...((data ?? {}) as Partial<ProgramStatus>) }));
}

export function startEducatorApplication(input: EducatorApplication): Promise<ProgramResult<string>> {
  return call(
    supabase.rpc('start_educator_application', {
      p_school_email: input.schoolEmail.trim(),
      p_school_name: input.schoolName.trim(),
      p_school_website: input.schoolWebsite.trim() || null,
      p_role: input.role.trim(),
    }),
    (data) => String(data),
  );
}

export function submitOrganizationApplication(input: OrganizationApplication): Promise<ProgramResult<string>> {
  return call(
    supabase.rpc('submit_organization_application', {
      p_org_type: input.orgType,
      p_org_name: input.orgName.trim(),
      p_website: input.website.trim(),
      p_ein: input.ein.trim() || null,
      p_role: input.role.trim(),
      p_note: input.note.trim() || null,
    }),
    (data) => String(data),
  );
}

export function withdrawProgramApplication(): Promise<ProgramResult<boolean>> {
  return call(supabase.rpc('withdraw_program_application'), (data) => data === true);
}

export function listProgramApplications(filter: AdminFilter): Promise<ProgramResult<AdminApplication[]>> {
  return call(supabase.rpc('admin_list_program_applications', { p_filter: filter }), (data) => (data ?? []) as AdminApplication[]);
}

export function decideProgramApplication(id: string, approve: boolean, note: string): Promise<ProgramResult<string>> {
  return call(
    supabase.rpc('admin_decide_program_application', { p_id: id, p_approve: approve, p_note: note.trim() || null }),
    (data) => String(data),
  );
}

/**
 * Every account with an active free plan, for revenue estimates. Uncapped,
 * unlike the review list. `[]` when the programs migration is not applied yet.
 */
export async function listActiveProgramUserIds(): Promise<ProgramResult<string[]>> {
  const { data, error } = await supabase.rpc('admin_active_program_user_ids');
  if (error) {
    // PGRST202: the function does not exist yet (SQL not run); no one can be on a free plan.
    if ((error as { code?: string }).code === 'PGRST202') return { ok: true, value: [] };
    return { ok: false, message: programErrorMessage(error) };
  }
  return { ok: true, value: Array.isArray(data) ? data.map(String) : [] };
}

export function revokeProgramMembership(id: string, note: string): Promise<ProgramResult<null>> {
  return call(supabase.rpc('admin_revoke_program_membership', { p_id: id, p_note: note.trim() || null }), () => null);
}

const TOKEN = /^[0-9a-f]{64}$/;

export function isProgramToken(value: string | null): value is string {
  return Boolean(value && TOKEN.test(value));
}

/** Confirms a school email with the token from the confirmation email. No sign-in needed. */
export async function confirmProgramEmail(token: string): Promise<ProgramResult<ConfirmResult>> {
  try {
    const response = await fetch(getSupabaseFunctionUrl('program-verify'), {
      method: 'POST',
      headers: getSupabaseFunctionHeaders(),
      body: JSON.stringify({ token }),
    });
    if (response.status === 400) return { ok: true, value: 'invalid' };
    if (!response.ok) return { ok: false, message: 'We could not confirm your email. Try again in a minute.' };
    const body = (await response.json().catch(() => null)) as { result?: unknown } | null;
    const result = body?.result;
    return {
      ok: true,
      value: result === 'approved' || result === 'pending_review' || result === 'expired' || result === 'email_in_use' ? result : 'invalid',
    };
  } catch {
    return { ok: false, message: 'We could not reach Univia. Check your connection and try again.' };
  }
}

/** "12-3456789" for display; digits only are stored. */
export function formatEin(ein: string | null): string {
  if (!ein) return '';
  const digits = ein.replace(/\D/g, '');
  return digits.length === 9 ? `${digits.slice(0, 2)}-${digits.slice(2)}` : ein;
}

const WEBSITE = /^(https?:\/\/)?(www\.)?([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i;

/** Same rule as public.program_website_host() plus the host check in the application functions. */
export function isValidWebsite(value: string): boolean {
  return WEBSITE.test(value.trim()) && value.trim().length <= 200;
}

/** Same rule as public.is_academic_domain(), for instant feedback in the form. */
export function isAcademicEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split('@')[1] ?? '';
  return /^([a-z0-9-]+\.)+(edu|k12\.[a-z]{2}\.us|edu\.[a-z]{2}|ac\.[a-z]{2})$/.test(domain);
}

export interface CampaignStatus {
  label: string;
  open: boolean;
  starts_at: string;
  ends_at: string;
  remaining: number;
}

const CLAIM_MESSAGES: Record<string, string> = {
  NOT_SIGNED_IN: 'Sign in to a Univia account to claim your year. If you just signed up, confirm your email first.',
  INVALID_CODE: 'That code doesn’t match. Check it against the calendar’s prize screen.',
  CLAIMS_CLOSED: 'Claims for this offer are closed.',
  CLAIMS_FULL: 'All the free years for this offer have been claimed.',
  ALREADY_CLAIMED: 'This account has already claimed its free year.',
  ALREADY_ACTIVE: 'This account already has a free plan or an application in progress, so it can’t also claim this one.',
};

/** Open or closed, and claims left. `null` when the campaign does not exist (or the SQL is not applied yet). */
export async function getCampaignStatus(slug: string): Promise<ProgramResult<CampaignStatus | null>> {
  const { data, error } = await supabase.rpc('program_campaign_status', { p_slug: slug });
  if (error) {
    if ((error as { code?: string }).code === 'PGRST202') return { ok: true, value: null };
    return { ok: false, message: 'We could not load this offer. Try again in a minute.' };
  }
  return { ok: true, value: (data ?? null) as CampaignStatus | null };
}

/** Claims the campaign for the signed-in account. Resolves to the membership's end date. */
export async function redeemProgramCode(slug: string, code: string): Promise<ProgramResult<string>> {
  const { data, error } = await supabase.rpc('redeem_program_code', { p_slug: slug, p_code: code.trim() });
  if (error) {
    const message = error.message ?? '';
    const key = Object.keys(CLAIM_MESSAGES).find((name) => message.includes(name));
    return { ok: false, message: key ? CLAIM_MESSAGES[key] : 'Something went wrong. Please try again.' };
  }
  return { ok: true, value: String(data) };
}
