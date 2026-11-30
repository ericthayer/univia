import { UserTier, TierFeatures } from '../types/auth';

/**
 * Plan catalog. Internal ids (`basic` / `pro` / `enterprise`) are stored on
 * profiles, so they stay fixed; only display names, prices and limits change.
 *
 * Copy rule: describe what the product does (finds, tracks, documents). Never
 * claim compliance, lawsuit protection, or legal advice.
 */
/**
 * What a visitor gets without an account. Mirrors the guest branch of
 * plan_audit_limit() / letter_quota() (calendar week, Monday UTC).
 */
export const GUEST_ALLOWANCE = {
  audits: '1 per week',
  letters: '1 per week',
} as const;

export const USER_TIERS: Record<UserTier, TierFeatures> = {
  basic: {
    name: 'Free',
    price: '$0',
    // Mirrors plan_audit_limit() and letter_quota() in
    // 20261125120000_raise_plan_limits.
    auditLimit: 'unlimited',
    features: [
      'Unlimited site audits',
      'Accessibility score and top issues',
      '5 demand letter analyses per month',
      'Self-serve help center'
    ],
    emailNotifications: true,
    webhooks: false,
    apiAccess: false,
  },
  pro: {
    name: 'Monitor',
    price: '$9',
    annualPrice: '$90',
    auditLimit: 'unlimited',
    features: [
      'Unlimited site audits',
      'Unlimited demand letter analyses',
      'Weekly scans of up to 25 pages',
      'Email alerts when new issues appear',
      'Fix tracker with re-scan confirmation',
      'Accessibility Remediation Record (printable)',
      'Accessibility statement generator',
      'PDF export'
    ],
    // Extra sites need payments (Stripe), which are not live yet.
    plannedFeatures: [
      'Extra sites $5/month or $50/year each'
    ],
    emailNotifications: true,
    webhooks: false,
    apiAccess: false,
  },
  enterprise: {
    name: 'Agency',
    price: 'Custom',
    // No cap on the server today; allowances are agreed per account.
    auditLimit: 'unlimited',
    features: [
      'Everything in Monitor',
      'Allowances set to fit your volume'
    ],
    plannedFeatures: [
      'Monitoring for 10+ sites',
      'Team seats',
      'API access and webhooks',
      'White-label PDF reports',
      'Remediation Record per client',
      'Priority support'
    ],
    emailNotifications: true,
    webhooks: false,
    apiAccess: false,
  }
};

/** `advent` is claimed with a code (20261130200000_advent_free_year), not applied for. */
export type ProgramTrack = 'educator' | 'organization' | 'advent';

export interface ProgramPlan {
  name: string;
  audience: string;
  /** Monitor sites included. Mirrors program_site_limit() in 20261129200000_free_programs. */
  siteLimit: number;
  verification: string;
  features: readonly string[];
}

/**
 * Free plans renewed every 12 months. Both grant Monitor (tier `pro`) while
 * active; the database records the track and the end date. Copy rule as above.
 */
export const PROGRAM_PLANS: Record<ProgramTrack, ProgramPlan> = {
  educator: {
    name: 'Education',
    audience: 'Teachers, students and school staff',
    siteLimit: 1,
    verification: 'Confirm your school email. Most school addresses are approved right away.',
    features: [
      'Everything in Monitor, free',
      'Monitor for 1 site, for non-commercial use',
      'Unlimited demand letter analyses',
      'Renew each year by confirming your school email again',
    ],
  },
  organization: {
    name: 'Nonprofit & School',
    audience: 'Nonprofits, schools, districts, libraries and human-service organizations',
    siteLimit: 3,
    verification: 'Apply with your organization’s website and, for US nonprofits, its EIN. We review every application by hand.',
    features: [
      'Everything in Monitor, free',
      'Monitor for up to 3 sites',
      'Unlimited demand letter analyses',
      'Renew each year with a reminder 30 days ahead',
    ],
  },
  advent: {
    name: 'Advent 2026',
    audience: 'People who finished the Advent 2026 design calendar',
    siteLimit: 1,
    verification: 'Claim it with the code from the calendar’s prize screen. One claim per account.',
    features: [
      'Everything in Monitor, free for 12 months',
      'Monitor for 1 site',
      'Unlimited demand letter analyses',
      'Moves back to the Free plan when the year ends; sites and history are kept',
    ],
  },
};

/** The advent campaign row in public.program_campaigns. */
export const ADVENT_CAMPAIGN = 'advent-2026';

/** How long an approved free plan lasts before it must be renewed. */
export const PROGRAM_TERM_MONTHS = 12;
