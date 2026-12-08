import type { MonitorIssue, MonitorSite, ScanRun, SiteDetail } from '../../../services/monitor.service';

/** Test data for the Monitor action tools. No real user data. */
export const acme: MonitorSite = { id: 'site-acme-0001', name: 'Acme', origin: 'https://acme.com', paused: false, created_at: '2024-01-01T00:00:00Z' };
export const acmeShop: MonitorSite = { id: 'site-shop-0002', name: 'Acme Shop', origin: 'https://shop.acme.com', paused: false, created_at: '2024-01-01T00:00:00Z' };
export const bakery: MonitorSite = { id: 'site-bake-0003', name: 'Bakery', origin: 'https://bakery.example', paused: false, created_at: '2024-01-01T00:00:00Z' };

export function run(overrides: Partial<ScanRun> = {}): ScanRun {
  return {
    id: 'run-1',
    trigger: 'scheduled',
    status: 'completed',
    pages_total: 3,
    pages_succeeded: 3,
    pages_failed: 0,
    new_issues: 0,
    resolved_issues: 0,
    open_issues: 2,
    created_at: '2024-01-02T00:00:00Z',
    started_at: '2024-01-02T00:00:00Z',
    completed_at: '2024-01-02T00:05:00Z',
    ...overrides,
  };
}

export function issue(overrides: Partial<MonitorIssue> = {}): MonitorIssue {
  return {
    id: 'a1b2c3d4-0000-4000-8000-000000000001',
    page_id: 'page-home',
    rule_id: 'color-contrast',
    title: 'Text has low contrast',
    severity: 'serious',
    element_count: 2,
    sample_items: [],
    state: 'open',
    first_seen_at: '2024-01-02T00:00:00Z',
    last_seen_at: '2024-01-02T00:00:00Z',
    ...overrides,
  };
}

export function detail(overrides: Partial<SiteDetail> = {}): SiteDetail {
  return {
    pages: [
      { id: 'page-home', url: 'https://acme.com/', created_at: '2024-01-01T00:00:00Z' },
      { id: 'page-pricing', url: 'https://acme.com/pricing', created_at: '2024-01-01T00:00:00Z' },
      { id: 'page-blog-a', url: 'https://acme.com/blog/launch', created_at: '2024-01-01T00:00:00Z' },
      { id: 'page-blog-b', url: 'https://acme.com/blog/news', created_at: '2024-01-01T00:00:00Z' },
    ],
    runs: [run()],
    latestResults: [],
    issues: [issue()],
    events: [],
    ...overrides,
  };
}
