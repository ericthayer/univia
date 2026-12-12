import { supabase } from './supabaseClient';
import type { ListingCategory, ListingCredential, ProfessionalResource } from '../types';

/**
 * Professional directory. Every read and write is a SECURITY DEFINER function
 * (supabase/migrations/20261212190000_professional_directory.sql); browsers
 * never read professional_resources directly.
 */

export type DirectoryResult<T> = { ok: true; value: T } | { ok: false; message: string };

export type ListingStatus =
  | 'pending_review'
  | 'changes_requested'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'withdrawn';

/** The caller's own listing as `my_professional_listing` returns it. */
export interface MyListing extends Omit<ProfessionalResource, 'approved_at'> {
  status: ListingStatus;
  attestation_version: string;
  attested_at: string;
  submitted_at: string;
  reviewed_at: string | null;
  review_note: string | null;
  approved_at: string | null;
  reconfirm_by: string | null;
  created_at: string;
  updated_at: string;
  reconfirm_open: boolean;
  lapsed: boolean;
}

/** What `submit_professional_listing` accepts. */
export interface ListingSubmission {
  category: ListingCategory;
  name: string;
  organization: string;
  description: string;
  website: string;
  contact_email: string;
  phone: string;
  location: string;
  service_states: string[];
  remote: boolean;
  services: string[];
  languages: string[];
  pricing_note: string;
  pro_bono: boolean;
  credentials: Array<Omit<ListingCredential, 'verified_at'>>;
  attest: boolean;
  attestation_version: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  NOT_SIGNED_IN: 'Sign in to a Univia account to apply.',
  ATTESTATION_REQUIRED: 'Accept each of the listing terms to continue.',
  INVALID_CREDENTIALS: 'Check your credentials. Attorneys need a bar admission with its state; a portfolio needs a link.',
  INVALID_INPUT: 'Check the highlighted fields and try again.',
  SUBMIT_LIMIT: 'You can submit 3 new applications a day. Try again tomorrow.',
  SUSPENDED: 'This listing is suspended. Reply to the email we sent you to sort it out.',
  NOT_DUE: 'Reconfirmation opens 30 days before your listing’s yearly date.',
};

export function directoryErrorMessage(error: { message?: string } | null | undefined): string {
  const message = error?.message ?? '';
  const code = Object.keys(ERROR_MESSAGES).find((key) => message.includes(key));
  return code ? ERROR_MESSAGES[code] : 'Something went wrong. Please try again.';
}

async function call<T>(
  promise: PromiseLike<{ data: unknown; error: { message?: string } | null }>,
  map: (data: unknown) => T,
): Promise<DirectoryResult<T>> {
  const { data, error } = await promise;
  if (error) return { ok: false, message: directoryErrorMessage(error) };
  return { ok: true, value: map(data) };
}

/** Approved, current listings with only their verified credentials. Readable signed out. */
export async function listPublicListings(): Promise<ProfessionalResource[]> {
  const { data, error } = await supabase.rpc('list_professional_listings');
  if (error) {
    console.error('Error loading professional listings:', error);
    return [];
  }
  return (data ?? []) as ProfessionalResource[];
}

/** The caller's open listing, or their last closed one; null when they never applied. */
export function getMyListing(): Promise<DirectoryResult<MyListing | null>> {
  return call(supabase.rpc('my_professional_listing'), (data) => (data ? (data as MyListing) : null));
}

/** Creates or edits the caller's listing. Resolves to the status afterwards. */
export function submitListing(listing: ListingSubmission): Promise<DirectoryResult<ListingStatus>> {
  return call(supabase.rpc('submit_professional_listing', { p_listing: listing }), (data) => String(data) as ListingStatus);
}

export function withdrawListing(): Promise<DirectoryResult<boolean>> {
  return call(supabase.rpc('withdraw_professional_listing'), (data) => data === true);
}

/** Keeps an approved listing live for another 12 months. Resolves to the new date. */
export function reconfirmListing(): Promise<DirectoryResult<string>> {
  return call(supabase.rpc('reconfirm_professional_listing'), (data) => String(data));
}

// Admin review -------------------------------------------------------------------

export type AdminListingFilter = 'pending' | 'live' | 'other';

/** A listing in the admin queue, as `admin_list_professional_listings` returns it. */
export interface AdminListing extends Omit<MyListing, 'reconfirm_open' | 'lapsed' | 'created_at' | 'updated_at'> {
  owner_user_id: string;
  account_email: string;
  account_name: string | null;
}

export type ReviewDecision = 'approve' | 'request_changes' | 'reject';

const ADMIN_MESSAGES: Record<string, string> = {
  NOT_ALLOWED: 'Only admins can do this.',
  NOTHING_VERIFIED: 'Tick at least one credential you checked. Attorneys need a checked bar admission.',
  INVALID_STATE: 'This listing changed since the page loaded. Refresh and try again.',
  INVALID_INPUT: 'Add a note for the applicant.',
};

function adminMessage(error: { message?: string } | null | undefined): string {
  const message = error?.message ?? '';
  const code = Object.keys(ADMIN_MESSAGES).find((key) => message.includes(key));
  return code ? ADMIN_MESSAGES[code] : directoryErrorMessage(error);
}

async function adminCall<T>(
  promise: PromiseLike<{ data: unknown; error: { message?: string } | null }>,
  map: (data: unknown) => T,
): Promise<DirectoryResult<T>> {
  const { data, error } = await promise;
  if (error) return { ok: false, message: adminMessage(error) };
  return { ok: true, value: map(data) };
}

export function listListingsForReview(filter: AdminListingFilter): Promise<DirectoryResult<AdminListing[]>> {
  return adminCall(supabase.rpc('admin_list_professional_listings', { p_filter: filter }), (data) => (data ?? []) as AdminListing[]);
}

/**
 * `verified`: 0-based positions of the credentials the admin checked (approve only).
 * `reviewed`: the credentials exactly as the queue showed them. The database
 * refuses the approval when the owner has changed them since.
 */
export function decideListing(
  id: string,
  decision: ReviewDecision,
  verified: number[],
  note: string,
  reviewed: ListingCredential[] | null = null,
): Promise<DirectoryResult<string>> {
  return adminCall(
    supabase.rpc('admin_decide_professional_listing', {
      p_id: id,
      p_decision: decision,
      p_verified: verified,
      p_note: note.trim() || null,
      p_reviewed_credentials: reviewed,
    }),
    (data) => String(data),
  );
}

export function suspendListing(id: string, note: string): Promise<DirectoryResult<null>> {
  return adminCall(supabase.rpc('admin_suspend_professional_listing', { p_id: id, p_note: note.trim() }), () => null);
}
