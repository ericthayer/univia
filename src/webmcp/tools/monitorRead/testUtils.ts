import type { MonitorIssue, MonitorSite, PageResult, ScanRun, SiteDetail } from '../../../services/monitor.service';

/** Fixture builders for the Monitor read tool tests. */

export function site(name: string, origin: string, overrides: Partial<MonitorSite> = {}): MonitorSite {
  return { id: `site-${name}`, name, origin, paused: false, created_at: '2026-01-01T00:00:00Z', ...overrides };
}

export function run(overrides: Partial<ScanRun> = {}): ScanRun {
  return {
    id: 'run-1',
    trigger: 'scheduled',
    status: 'completed',
    pages_total: 2,
    pages_succeeded: 2,
    pages_failed: 0,
    new_issues: 1,
    resolved_issues: 0,
    open_issues: 3,
    created_at: '2026-05-01T00:00:00Z',
    started_at: '2026-05-01T00:00:01Z',
    completed_at: '2026-05-01T00:05:00Z',
    ...overrides,
  };
}

export function issue(index: number, overrides: Partial<MonitorIssue> = {}): MonitorIssue {
  return {
    id: `issue-uuid-${index}`,
    page_id: 'page-home',
    rule_id: 'color-contrast',
    title: `Issue ${index}`,
    severity: 'serious',
    element_count: 2,
    sample_items: [{ selector: '#hero', snippet: '<div class="secret-markup">x</div>', label: 'Hero' }],
    state: 'open',
    first_seen_at: '2026-04-01T00:00:00Z',
    last_seen_at: '2026-05-01T00:00:00Z',
    ...overrides,
  };
}

export function result(pageId: string, url: string, score: number | null): PageResult {
  return { id: `result-${pageId}`, page_id: pageId, url, status: 'succeeded', error_code: null, accessibility_score: score };
}

export function detail(overrides: Partial<SiteDetail> = {}): SiteDetail {
  return {
    pages: [
      { id: 'page-home', url: 'https://acme.test/', created_at: '2026-01-01T00:00:00Z' },
      { id: 'page-contact', url: 'https://acme.test/contact', created_at: '2026-01-01T00:00:00Z' },
    ],
    runs: [run()],
    latestResults: [result('page-home', 'https://acme.test/', 82), result('page-contact', 'https://acme.test/contact', 95)],
    issues: [
      issue(1, { severity: 'critical' }),
      issue(2, { page_id: 'page-contact', state: 'marked_fixed' }),
      issue(3, { severity: 'minor' }),
      issue(4, { state: 'resolved' }),
    ],
    events: [],
    ...overrides,
  };
}
