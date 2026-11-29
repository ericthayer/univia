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
