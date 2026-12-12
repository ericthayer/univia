import type { CredentialKind, ListingCategory, ListingCredential } from '../types';

/**
 * Labels for the professional directory. Keys mirror the checks in
 * supabase/migrations/20261212190000_professional_directory.sql
 * (category, directory_allowed_services, directory_clean_credentials).
 */

export interface CategoryConfig {
  label: string;
  /** Plural, for filters and headings. */
  plural: string;
  /** Name in `components/ui/Icon`. */
  icon: string;
}

export const LISTING_CATEGORIES: Record<ListingCategory, CategoryConfig> = {
  ada_attorney: { label: 'ADA defense attorney', plural: 'ADA defense attorneys', icon: 'gavel' },
  accessibility_auditor: { label: 'Accessibility auditor', plural: 'Accessibility auditors', icon: 'fact_check' },
  remediation_developer: { label: 'Remediation developer', plural: 'Remediation developers', icon: 'tools' },
  accessibility_consultant: { label: 'Accessibility consultant', plural: 'Accessibility consultants', icon: 'people' },
};

export const CATEGORY_ORDER: ListingCategory[] = [
  'ada_attorney',
  'accessibility_auditor',
  'remediation_developer',
  'accessibility_consultant',
];

export const SERVICE_LABELS: Record<string, string> = {
  demand_letter_defense: 'Demand letter defense',
  litigation_defense: 'Litigation defense',
  compliance_counseling: 'Compliance counseling',
  settlement_review: 'Settlement review',
  manual_audit: 'Manual WCAG audit',
  vpat_acr: 'VPAT / ACR',
  assistive_tech_testing: 'Assistive technology testing',
  remediation_verification: 'Fix verification',
  document_audit: 'Document audit',
  code_remediation: 'Code remediation',
  design_system: 'Design system fixes',
  document_remediation: 'Document remediation',
  mobile_remediation: 'Mobile app remediation',
  training: 'Training',
  policy_program: 'Policy and program setup',
  procurement: 'Procurement review',
  design_review: 'Design review',
};

export const CREDENTIAL_LABELS: Record<CredentialKind, string> = {
  bar: 'Bar admission',
  iaap_cpacc: 'IAAP CPACC',
  iaap_was: 'IAAP WAS',
  iaap_cpwa: 'IAAP CPWA',
  portfolio: 'Portfolio',
  other: 'Credential',
};

export function serviceLabel(service: string): string {
  return SERVICE_LABELS[service] ?? service;
}

/** Services each category may offer; same lists as public.directory_allowed_services. */
export const CATEGORY_SERVICES: Record<ListingCategory, string[]> = {
  ada_attorney: ['demand_letter_defense', 'litigation_defense', 'compliance_counseling', 'settlement_review'],
  accessibility_auditor: ['manual_audit', 'vpat_acr', 'assistive_tech_testing', 'remediation_verification', 'document_audit'],
  remediation_developer: ['code_remediation', 'design_system', 'document_remediation', 'mobile_remediation', 'remediation_verification'],
  accessibility_consultant: ['training', 'policy_program', 'procurement', 'design_review', 'manual_audit'],
};

/** Credential kinds offered per category. Attorneys list a bar admission; the others may not. */
export const CATEGORY_CREDENTIALS: Record<ListingCategory, CredentialKind[]> = {
  ada_attorney: ['bar', 'other'],
  accessibility_auditor: ['iaap_cpwa', 'iaap_was', 'iaap_cpacc', 'portfolio', 'other'],
  remediation_developer: ['iaap_was', 'iaap_cpwa', 'iaap_cpacc', 'portfolio', 'other'],
  accessibility_consultant: ['iaap_cpacc', 'iaap_cpwa', 'iaap_was', 'portfolio', 'other'],
};

/** What the identifier field asks for, per credential kind. */
export const CREDENTIAL_IDENTIFIER_LABELS: Record<CredentialKind, string> = {
  bar: 'Bar number',
  iaap_cpacc: 'Name on the certificate',
  iaap_was: 'Name on the certificate',
  iaap_cpwa: 'Name on the certificate',
  portfolio: 'What it shows',
  other: 'Credential name and number',
};

/** Two-letter codes the service-area and bar fields accept. */
export const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas',
  KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts',
  MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico',
  NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  VI: 'U.S. Virgin Islands', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

/**
 * Listing terms the applicant accepts. Bump the version when the wording
 * changes; it is stored on the listing (attestation_version).
 */
export const ATTESTATION_VERSION = '2026-12-12';

export interface Attestation {
  id: string;
  label: string;
  /** Shown only for these categories; all categories when omitted. */
  categories?: ListingCategory[];
}

export const ATTESTATIONS: Attestation[] = [
  {
    id: 'accurate',
    label: 'The details and credentials above are accurate. I will update or withdraw this listing if they change.',
  },
  {
    id: 'no_plaintiff',
    label: 'I do not file ADA Title III accessibility claims or send demand letters on behalf of plaintiffs.',
    categories: ['ada_attorney'],
  },
  {
    id: 'no_overlays',
    label: 'I do not sell or recommend accessibility overlays or widgets as a way to meet WCAG or the ADA.',
  },
  {
    id: 'terms',
    label: 'Listings are free and are not an endorsement. Univia checks credentials before listing and can remove a listing at any time.',
  },
];

export function attestationsFor(category: ListingCategory): Attestation[] {
  return ATTESTATIONS.filter((item) => !item.categories || item.categories.includes(category));
}

/**
 * Where an admin checks a credential. Bar lookups differ by state, so this
 * opens a web search for that state's official attorney search.
 */
export function credentialLookupUrl(kind: CredentialKind, jurisdiction?: string): string | null {
  if (kind === 'bar' && jurisdiction && US_STATES[jurisdiction]) {
    return `https://www.google.com/search?q=${encodeURIComponent(`${US_STATES[jurisdiction]} state bar attorney search`)}`;
  }
  if (kind === 'iaap_cpacc' || kind === 'iaap_was' || kind === 'iaap_cpwa') {
    return 'https://www.accessibilityassociation.org/';
  }
  return null;
}

/**
 * The public directory stays hidden until this many listings are approved, so
 * a near-empty directory never reads as an endorsement of the few in it.
 */
export const MIN_PUBLIC_LISTINGS = 5;

/** Where "Report this listing" goes. */
export const DIRECTORY_REPORT_EMAIL = 'hello@univia.help';

export function reportListingHref(name: string): string {
  const subject = `Report a directory listing: ${name}`;
  const body = 'What is wrong with this listing? (For example: plaintiff-side work, overlay sales, wrong credentials, or contact details that no longer work.)\n\n';
  return `mailto:${DIRECTORY_REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Short public label for a credential an admin checked, e.g. "Bar: CA" or "IAAP CPWA". */
export function credentialBadge(credential: ListingCredential): string {
  switch (credential.kind) {
    case 'bar':
      return credential.jurisdiction ? `Bar: ${credential.jurisdiction}` : 'Bar admission';
    case 'portfolio':
      return 'Portfolio checked';
    case 'other':
      return 'Credential checked';
    default:
      return CREDENTIAL_LABELS[credential.kind];
  }
}

/** Accessible description of a credential badge. */
export function credentialBadgeLabel(credential: ListingCredential): string {
  if (credential.kind === 'bar') {
    const state = credential.jurisdiction ? US_STATES[credential.jurisdiction] ?? credential.jurisdiction : null;
    return state ? `Bar admission in ${state}, checked by Univia` : 'Bar admission, checked by Univia';
  }
  return `${CREDENTIAL_LABELS[credential.kind]}, checked by Univia`;
}
