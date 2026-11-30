import type { IssueEvent, MonitorIssue, MonitorPage, PageResult, ScanRun } from '../../../services/monitor.service';

/** Fixture data for the Monitor examples. Fixed dates keep screenshots stable. */
const run = (overrides: Partial<ScanRun> & Pick<ScanRun, 'id' | 'trigger' | 'status' | 'created_at'>): ScanRun => ({
  pages_total: 5,
  pages_succeeded: 5,
  pages_failed: 0,
  new_issues: 0,
  resolved_issues: 0,
  open_issues: 0,
  started_at: overrides.created_at,
  completed_at: overrides.created_at,
  ...overrides,
});

export const SAMPLE_RUNS: readonly ScanRun[] = [
  run({ id: 'r4', trigger: 'manual', status: 'running', created_at: '2026-11-24T15:05:00Z', completed_at: null }),
  run({ id: 'r3', trigger: 'scheduled', status: 'completed', created_at: '2026-11-23T09:00:00Z', new_issues: 1, resolved_issues: 3, open_issues: 4 }),
  run({ id: 'r2', trigger: 'recheck', status: 'completed', created_at: '2026-11-18T16:42:00Z', pages_total: 1, pages_succeeded: 1, resolved_issues: 1, open_issues: 6 }),
  run({ id: 'r1', trigger: 'initial', status: 'failed', created_at: '2026-11-16T09:00:00Z', pages_succeeded: 3, pages_failed: 2, new_issues: 7, open_issues: 7 }),
];

export const SAMPLE_PAGES: readonly MonitorPage[] = [
  { id: 'p1', url: 'https://shop.example.com/', created_at: '2026-11-16T09:00:00Z' },
  { id: 'p2', url: 'https://shop.example.com/cart', created_at: '2026-11-16T09:00:00Z' },
  { id: 'p3', url: 'https://shop.example.com/contact', created_at: '2026-11-16T09:00:00Z' },
];

export const SAMPLE_RESULTS: Readonly<Record<string, PageResult>> = {
  p1: { id: 'x1', page_id: 'p1', url: SAMPLE_PAGES[0].url, status: 'succeeded', error_code: null, accessibility_score: 96 },
  p2: { id: 'x2', page_id: 'p2', url: SAMPLE_PAGES[1].url, status: 'succeeded', error_code: null, accessibility_score: 78 },
  p3: { id: 'x3', page_id: 'p3', url: SAMPLE_PAGES[2].url, status: 'failed', error_code: 'timeout', accessibility_score: null },
};

export const SAMPLE_ISSUE: MonitorIssue = {
  id: 'i1',
  page_id: 'p2',
  rule_id: 'color-contrast',
  title: 'Text does not have enough contrast with its background',
  severity: 'serious',
  element_count: 4,
  sample_items: [{ selector: '.cart-total small', snippet: '<small>Taxes calculated at checkout</small>' }],
  state: 'open',
  first_seen_at: '2026-11-16T09:00:00Z',
  last_seen_at: '2026-11-23T09:00:00Z',
};

export const SAMPLE_HISTORY: readonly IssueEvent[] = [
  { id: 1, issue_id: 'i1', run_id: 'r1', kind: 'detected', note: null, created_at: '2026-11-16T09:00:00Z' },
  { id: 2, issue_id: 'i1', run_id: null, kind: 'marked_fixed', note: 'Darkened the caption color.', created_at: '2026-11-19T11:20:00Z' },
  { id: 3, issue_id: 'i1', run_id: 'r3', kind: 'fix_not_confirmed', note: null, created_at: '2026-11-23T09:00:00Z' },
];
