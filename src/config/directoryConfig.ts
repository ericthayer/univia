import type { CredentialKind, ListingCategory } from '../types';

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
