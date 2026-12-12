/**
 * Canned rows the mocked Supabase backend serves. IDs are stable so specs can
 * assert on them. Shapes follow the columns the app selects, not full tables.
 */

export const SUPABASE_ORIGIN = 'https://test-project.supabase.co';

export const USER_ID = '00000000-0000-4000-8000-000000000001';
export const GUEST_ID = '00000000-0000-4000-8000-000000000002';
export const USER_EMAIL = 'e2e@example.com';
export const USER_PASSWORD = 'correct-horse-battery-staple';

export const AUDIT_SESSION_ID = '10000000-0000-4000-8000-000000000001';
export const AUDITED_URL = 'https://example.com/';
export const SITE_ID = '20000000-0000-4000-8000-000000000001';
export const SITE_NAME = 'Example Storefront';
export const LETTER_ID = '30000000-0000-4000-8000-000000000001';

/** What the mocked billing-session returns. The browser never reaches Stripe: specs intercept these. */
export const STRIPE_CHECKOUT_URL = 'https://checkout.stripe.com/c/pay/cs_test_e2e';
export const STRIPE_PORTAL_URL = 'https://billing.stripe.com/p/session/test_e2e';

const NOW = '2026-12-01T12:00:00.000Z';

export type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;

export function profileRow(overrides: Row = {}): Row {
  return {
    id: USER_ID,
    email: USER_EMAIL,
    full_name: 'E2E Tester',
    tier: 'pro',
    audit_limit: 100,
    is_admin: false,
    status: 'active',
    audit_count: 0,
    last_login: NOW,
    created_at: NOW,
    updated_at: NOW,
    ...overrides,
  };
}

/** The row Stripe's webhook writes once Monitor Checkout is paid. */
export function monitorSubscriptionRow(): Row {
  return {
    id: '40000000-0000-4000-8000-000000000001',
    user_id: USER_ID,
    plan: 'monitor',
    status: 'active',
    billing_interval: 'year',
    cancel_at_period_end: false,
    current_period_end: '2027-12-01T12:00:00.000Z',
    ended_at: null,
    updated_at: NOW,
  };
}

function auditRow(id: string, device: 'mobile' | 'desktop', accessibility: number): Row {
  return {
    id,
    business_id: null,
    user_id: USER_ID,
    url_scanned: AUDITED_URL,
    accessibility_score: accessibility,
    performance_score: 88,
    best_practices_score: 95,
    seo_score: 90,
    screenshot_url: null,
    device_type: device,
    audit_session_id: AUDIT_SESSION_ID,
    created_at: NOW,
  };
}

function violationRow(id: string, auditId: string, severity: string, title: string): Row {
  return {
    id,
    audit_id: auditId,
    title,
    description: `${title}.`,
    severity,
    wcag_guideline: '1.1.1',
    affected_selector: 'img.hero',
    remediation_steps: ['Add a text alternative.'],
    element_screenshot_url: null,
    compliance_level: 'A',
    impact: severity,
    created_at: NOW,
  };
}

/** Rows that exist only after the mocked audit function "runs". */
export function auditResultRows(): Tables {
  return {
    accessibility_audits: [
      auditRow('11000000-0000-4000-8000-000000000001', 'mobile', 82),
      auditRow('11000000-0000-4000-8000-000000000002', 'desktop', 86),
    ],
    violations: [
      violationRow('12000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000001', 'critical', 'Images must have alternate text'),
      violationRow('12000000-0000-4000-8000-000000000002', '11000000-0000-4000-8000-000000000002', 'serious', 'Images must have alternate text'),
    ],
  };
}

export function monitorRows(): Tables {
  const pageId = '21000000-0000-4000-8000-000000000001';
  const runId = '22000000-0000-4000-8000-000000000001';
  return {
    sites: [{ id: SITE_ID, name: SITE_NAME, origin: 'https://shop.example.com', paused: false, created_at: NOW }],
    site_pages: [{ id: pageId, site_id: SITE_ID, url: 'https://shop.example.com/', created_at: NOW, removed_at: null }],
    scan_runs: [
      {
        id: runId,
        site_id: SITE_ID,
        trigger: 'initial',
        status: 'completed',
        pages_total: 1,
        pages_succeeded: 1,
        pages_failed: 0,
        new_issues: 1,
        resolved_issues: 0,
        open_issues: 1,
        created_at: NOW,
        started_at: NOW,
        completed_at: NOW,
      },
    ],
    scan_page_results: [
      { id: '23000000-0000-4000-8000-000000000001', page_id: pageId, url: 'https://shop.example.com/', status: 'succeeded', error_code: null, accessibility_score: 74, created_at: NOW },
    ],
    issues: [
      {
        id: '24000000-0000-4000-8000-000000000001',
        site_id: SITE_ID,
        page_id: pageId,
        rule_id: 'color-contrast',
        title: 'Background and foreground colors do not have a sufficient contrast ratio',
        severity: 'serious',
        element_count: 3,
        sample_items: [{ selector: 'a.cta', snippet: '<a class="cta">Shop now</a>' }],
        state: 'open',
        first_seen_at: NOW,
        last_seen_at: NOW,
      },
    ],
    issue_events: [
      { id: 1, site_id: SITE_ID, issue_id: '24000000-0000-4000-8000-000000000001', run_id: runId, kind: 'detected', note: null, created_at: NOW },
    ],
    remediation_records: [],
    notification_settings: [],
  };
}

export function letterAnalysisResponse(): Row {
  return {
    success: true,
    letter_id: LETTER_ID,
    analysis: {
      documentSummary: 'A demand letter alleging the website is not accessible to screen reader users.',
      documentType: 'ADA Demand Letter',
      keyPoints: ['Alleges missing image alternative text', 'Requests remediation within 30 days'],
      recommendedActions: ['Consult an attorney', 'Run an accessibility audit'],
      urgencyLevel: 'high',
      additionalResources: [],
      extractedData: {
        plaintiffName: 'Jordan Example',
        attorneyName: 'Sam Counsel',
        attorneyFirm: 'Counsel & Partners',
        responseDeadline: '2027-01-15',
        settlementAmount: 15000,
        violationsCited: ['WCAG 2.1 SC 1.1.1'],
      },
      confidenceScores: {},
      extractedEntities: { persons: [], organizations: [], dates: [], amounts: [] },
      questionsForAttorney: [],
      legalAnalysis: { claimType: 'ADA Title III' },
    },
  };
}

export function letterRow(): Row {
  return {
    id: LETTER_ID,
    file_name: 'demand-letter.pdf',
    upload_date: NOW,
    plaintiff_name: 'Jordan Example',
    attorney_name: 'Sam Counsel',
    response_deadline: '2027-01-15',
    settlement_amount: 15000,
    analysis_summary: 'A demand letter alleging the website is not accessible to screen reader users.',
    risk_level: 'high',
    status: 'pending',
    ai_model_version: 'mock',
    file_storage_path: null,
    created_at: NOW,
  };
}
