import type { CredentialKind, ListingCategory } from '../../types';
import type { ListingSubmission, MyListing } from '../../services/directory.service';
import { ATTESTATION_VERSION, CATEGORY_CREDENTIALS, CATEGORY_SERVICES, US_STATES } from '../../config/directoryConfig';

/**
 * Form state, validation and payload for the listing application. Rules mirror
 * public.submit_professional_listing so most mistakes are caught before the
 * round trip; the server stays the authority.
 */

export interface CredentialDraft {
  /** Stable key for React lists; not sent. */
  key: string;
  kind: CredentialKind;
  identifier: string;
  jurisdiction: string;
  url: string;
}

export interface ListingDraft {
  category: ListingCategory;
  name: string;
  organization: string;
  description: string;
  website: string;
  contactEmail: string;
  phone: string;
  location: string;
  /** Comma or space separated two-letter codes, as typed. */
  states: string;
  remote: boolean;
  services: string[];
  /** Comma separated, as typed. */
  languages: string;
  pricingNote: string;
  proBono: boolean;
  credentials: CredentialDraft[];
  /** Attestation ids the applicant ticked. */
  attested: string[];
}

export type ListingField =
  | 'category'
  | 'name'
  | 'description'
  | 'website'
  | 'contactEmail'
  | 'states'
  | 'services'
  | 'languages'
  | 'credentials'
  | 'attested';

/** Which control of a credential row is wrong, so the error sits on (and focus goes to) that control. */
export interface CredentialRowError {
  field: 'identifier' | 'jurisdiction' | 'url';
  message: string;
}

export type ListingErrors = Partial<Record<ListingField, string>> & { credentialRows?: Record<string, CredentialRowError> };

let keySeed = 0;
export function newCredential(kind: CredentialKind): CredentialDraft {
  keySeed += 1;
  return { key: `cred-${keySeed}`, kind, identifier: '', jurisdiction: '', url: '' };
}

export function emptyDraft(category: ListingCategory = 'ada_attorney'): ListingDraft {
  return {
    category,
    name: '',
    organization: '',
    description: '',
    website: '',
    contactEmail: '',
    phone: '',
    location: '',
    states: '',
    remote: false,
    services: [],
    languages: '',
    pricingNote: '',
    proBono: false,
    credentials: [newCredential(CATEGORY_CREDENTIALS[category][0])],
    attested: [],
  };
}

/** Prefills the form from the caller's listing. Terms must be accepted again. */
export function draftFromListing(listing: MyListing): ListingDraft {
  return {
    category: listing.category,
    name: listing.name,
    organization: listing.organization ?? '',
    description: listing.description,
    website: listing.website,
    contactEmail: listing.contact_email ?? '',
    phone: listing.phone ?? '',
    location: listing.location ?? '',
    states: listing.service_states.join(', '),
    remote: listing.remote,
    services: listing.services,
    languages: listing.languages.join(', '),
    pricingNote: listing.pricing_note ?? '',
    proBono: listing.pro_bono,
    credentials: listing.credentials.map((credential) => ({
      ...newCredential(credential.kind),
      identifier: credential.identifier,
      jurisdiction: credential.jurisdiction ?? '',
      url: credential.url ?? '',
    })),
    attested: [],
  };
}

/** Moves the form to another category, keeping what still applies. */
export function changeCategory(draft: ListingDraft, category: ListingCategory): ListingDraft {
  const kinds = CATEGORY_CREDENTIALS[category];
  const credentials = draft.credentials.filter((credential) => kinds.includes(credential.kind));
  return {
    ...draft,
    category,
    services: draft.services.filter((service) => CATEGORY_SERVICES[category].includes(service)),
    credentials: credentials.length > 0 ? credentials : [newCredential(kinds[0])],
  };
}

export function parseStates(value: string): string[] {
  return [...new Set(value.split(/[\s,]+/).map((code) => code.trim().toUpperCase()).filter(Boolean))];
}

export function parseList(value: string): string[] {
  return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))];
}

/**
 * Adds https:// when the applicant left the scheme off, upgrades http, and
 * lowercases the host (the server's check is case-sensitive). Path case is kept.
 */
export function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const withoutScheme = trimmed.replace(/^https?:\/\//i, '');
  const slash = withoutScheme.search(/[/?#]/);
  const host = slash === -1 ? withoutScheme : withoutScheme.slice(0, slash);
  const rest = slash === -1 ? '' : withoutScheme.slice(slash);
  return `https://${host.toLowerCase()}${rest}`;
}

const URL_PATTERN = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;

export function validateDraft(draft: ListingDraft, requiredAttestations: string[]): ListingErrors {
  const errors: ListingErrors = {};
  if (draft.name.trim().length < 2) errors.name = 'Enter your name or your firm’s name.';
  const description = draft.description.trim().length;
  if (description < 40 || description > 500) errors.description = 'Describe what you do in 40 to 500 characters.';
  const website = normalizeUrl(draft.website);
  if (!URL_PATTERN.test(website) || website.length > 200) errors.website = 'Enter your website, like example.com.';
  if (draft.contactEmail.trim() && !EMAIL_PATTERN.test(draft.contactEmail.trim())) {
    errors.contactEmail = 'Enter a valid email address, or leave it blank.';
  }
  const states = parseStates(draft.states);
  const unknown = states.filter((code) => !US_STATES[code]);
  if (unknown.length > 0) errors.states = `Use two-letter state codes. Not recognized: ${unknown.join(', ')}.`;
  else if (!draft.remote && states.length === 0) errors.states = 'List the states you serve, or choose remote.';
  if (draft.services.length === 0) errors.services = 'Choose at least one service.';
  const languages = parseList(draft.languages);
  if (languages.length > 10 || languages.some((language) => language.length > 40)) {
    errors.languages = 'List up to 10 languages, separated by commas.';
  }

  const rows: Record<string, CredentialRowError> = {};
  for (const credential of draft.credentials) {
    const url = normalizeUrl(credential.url);
    if (!credential.identifier.trim()) rows[credential.key] = { field: 'identifier', message: 'Fill in this credential, or remove it.' };
    else if (credential.kind === 'bar' && !US_STATES[credential.jurisdiction]) rows[credential.key] = { field: 'jurisdiction', message: 'Choose the state of admission.' };
    else if (credential.kind === 'portfolio' && !URL_PATTERN.test(url)) rows[credential.key] = { field: 'url', message: 'Add a link to the portfolio.' };
    else if (credential.kind !== 'bar' && credential.url.trim() && (!URL_PATTERN.test(url) || url.length > 200)) {
      rows[credential.key] = { field: 'url', message: 'Enter a valid link, or leave it blank.' };
    }
  }
  if (Object.keys(rows).length > 0) errors.credentialRows = rows;
  if (draft.credentials.length === 0) errors.credentials = 'Add at least one credential.';
  else if (draft.category === 'ada_attorney' && !draft.credentials.some((credential) => credential.kind === 'bar')) {
    errors.credentials = 'Attorneys are listed on an active bar admission.';
  }

  if (requiredAttestations.some((id) => !draft.attested.includes(id))) errors.attested = 'Accept each of the listing terms.';
  return errors;
}

export function hasErrors(errors: ListingErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function toSubmission(draft: ListingDraft): ListingSubmission {
  return {
    category: draft.category,
    name: draft.name.trim(),
    organization: draft.organization.trim(),
    description: draft.description.trim(),
    website: normalizeUrl(draft.website),
    contact_email: draft.contactEmail.trim(),
    phone: draft.phone.trim(),
    location: draft.location.trim(),
    service_states: parseStates(draft.states),
    remote: draft.remote,
    services: draft.services,
    languages: parseList(draft.languages),
    pricing_note: draft.pricingNote.trim(),
    pro_bono: draft.proBono,
    credentials: draft.credentials.map((credential) => ({
      kind: credential.kind,
      identifier: credential.identifier.trim(),
      ...(credential.jurisdiction ? { jurisdiction: credential.jurisdiction } : {}),
      ...(credential.url.trim() ? { url: normalizeUrl(credential.url) } : {}),
    })),
    attest: true,
    attestation_version: ATTESTATION_VERSION,
  };
}
