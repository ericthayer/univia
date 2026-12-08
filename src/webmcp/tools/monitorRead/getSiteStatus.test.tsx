import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { listSites, loadLatestFullScan, loadSiteDetail } from '../../../services/monitor.service';
import { useGetSiteStatusTool } from './getSiteStatus';
import { detail, issue, result, run, site } from './testUtils';

vi.mock('../../../services/monitor.service', () => ({
  listSites: vi.fn(),
  getMonitorSiteLimit: vi.fn(),
  loadLatestFullScan: vi.fn(),
  loadSiteDetail: vi.fn(),
  isRunActive: (r?: { status: string }) => r?.status === 'queued' || r?.status === 'running',
}));

function Tools({ enabled = true }: { enabled?: boolean }) {
  useGetSiteStatusTool(enabled);
  return null;
}

const acme = site('Acme Shop', 'https://acme.test');
const acmeBlog = site('Acme Blog', 'https://blog.acme-news.test');

interface StatusOutput {
  site: { name: string; origin: string; paused: boolean };
  scan_in_progress: boolean;
  latest_full_scan: Record<string, unknown> | null;
  open_by_severity: Record<string, number>;
  pages: { path: string; score: number | null; open_issues: number }[];
  pages_total: number;
  status_filter: string;
  items: { id: string; title: string; rule: string; severity: string; state: string; page: string; elements: number }[];
  total_count: number;
  page: number;
  page_size: number;
  next_page: number | null;
  truncated?: true;
}

async function ready() {
  render(<Tools />);
  await waitFor(() => expect(getTool('get_site_status')).toBeDefined());
}

describe('get_site_status', () => {
  beforeEach(() => {
    installModelContext();
    vi.mocked(listSites).mockResolvedValue({ ok: true, value: [acme, acmeBlog] });
    vi.mocked(loadSiteDetail).mockResolvedValue({ ok: true, value: detail() });
    vi.mocked(loadLatestFullScan).mockResolvedValue({ ok: true, value: null });
  });

  afterEach(() => {
    uninstallModelContext();
    vi.clearAllMocks();
  });

  it('is not registered without Monitor access', async () => {
    render(<Tools enabled={false} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getTool('get_site_status')).toBeUndefined();
  });

  it('is registered as a read-only tool that returns untrusted content', async () => {
    await ready();
    expect(getTool('get_site_status')?.annotations).toEqual({ readOnlyHint: true, untrustedContentHint: true });
  });

  it('summarizes the site, its latest full scan, worst pages and active issues', async () => {
    await ready();
    const output = await callToolJson<StatusOutput>('get_site_status', { site: 'acme.test' });
    expect(output.site).toEqual({ name: 'Acme Shop', origin: 'https://acme.test', paused: false });
    expect(output.scan_in_progress).toBe(false);
    expect(output.latest_full_scan).toEqual({
      completed_at: '2026-05-01T00:05:00Z',
      trigger: 'scheduled',
      pages_scanned: 2,
      pages_failed: 0,
      new_issues: 1,
      resolved_issues: 0,
      open_issues: 3,
    });
    expect(output.open_by_severity).toEqual({ critical: 1, serious: 1, moderate: 0, minor: 1 });
    expect(output.pages).toEqual([
      { path: '/', score: 82, open_issues: 2 },
      { path: '/contact', score: 95, open_issues: 1 },
    ]);
    expect(output.pages_total).toBe(2);
    expect(output.status_filter).toBe('active');
    expect(output.items).toEqual([
      { id: 'issue-uu', title: 'Issue 1', rule: 'color-contrast', severity: 'critical', state: 'open', page: '/', elements: 2 },
      { id: 'issue-uu', title: 'Issue 2', rule: 'color-contrast', severity: 'serious', state: 'marked_fixed', page: '/contact', elements: 2 },
      { id: 'issue-uu', title: 'Issue 3', rule: 'color-contrast', severity: 'minor', state: 'open', page: '/', elements: 2 },
    ]);
    expect(output.total_count).toBe(3);
    expect(output.next_page).toBeNull();
    expect(vi.mocked(loadSiteDetail)).toHaveBeenCalledWith(acme.id);
  });

  it('returns short references but never full IDs or scanned markup', async () => {
    await ready();
    const text = parseToolText(await callTool('get_site_status', { site: 'Acme Shop', status: 'all' }));
    expect(text).not.toContain('issue-uuid');
    expect(text).not.toContain('page-home');
    expect(text).not.toContain('site-');
    expect(text).not.toContain('secret-markup');
    expect(text).not.toContain('<');
  });

  it('returns the eight-character issue references used by actions', async () => {
    vi.mocked(loadSiteDetail).mockResolvedValue({
      ok: true,
      value: detail({ issues: [issue(1, { id: 'a1b2c3d4-0000-4000-8000-000000000001' })] }),
    });
    await ready();
    const output = await callToolJson<{ items: { id: string }[] }>('get_site_status', { site: 'Acme Shop' });
    expect(output.items[0].id).toBe('a1b2c3d4');
  });

  it('returns candidates when the site is ambiguous', async () => {
    await ready();
    const output = await callToolJson<{ candidates: unknown[]; message: string }>('get_site_status', { site: 'acme' });
    expect(output.candidates).toEqual([
      { name: 'Acme Shop', origin: 'https://acme.test' },
      { name: 'Acme Blog', origin: 'https://blog.acme-news.test' },
    ]);
    expect(output.message).toMatch(/which one/i);
    expect(vi.mocked(loadSiteDetail)).not.toHaveBeenCalled();
  });

  it('lists the user’s sites when no site matches', async () => {
    await ready();
    const response = await callTool('get_site_status', { site: 'globex' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain('Acme Shop');
  });

  it('says so when the user monitors no sites', async () => {
    vi.mocked(listSites).mockResolvedValue({ ok: true, value: [] });
    await ready();
    const response = await callTool('get_site_status', { site: 'acme' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain('You do not monitor any sites yet.');
  });

  it.each([
    ['open', ['Issue 1', 'Issue 3']],
    ['marked_fixed', ['Issue 2']],
    ['resolved', ['Issue 4']],
    ['all', ['Issue 1', 'Issue 2', 'Issue 4', 'Issue 3']],
  ])('filters issues by status %s', async (status, titles) => {
    await ready();
    const output = await callToolJson<StatusOutput>('get_site_status', { site: 'Acme Shop', status });
    expect(output.status_filter).toBe(status);
    expect(output.items.map((item) => item.title)).toEqual(titles);
    // Severity counts always describe active issues, whatever the filter.
    expect(output.open_by_severity).toEqual({ critical: 1, serious: 1, moderate: 0, minor: 1 });
  });

  it('narrows to one page by path or full URL', async () => {
    await ready();
    for (const pageUrl of ['/contact', 'https://acme.test/contact/', 'acme.test/contact', 'contact']) {
      const output = await callToolJson<StatusOutput>('get_site_status', { site: 'Acme Shop', page_url: pageUrl });
      expect(output.pages).toEqual([{ path: '/contact', score: 95, open_issues: 1 }]);
      expect(output.pages_total).toBe(1);
      expect(output.items.map((item) => item.title)).toEqual(['Issue 2']);
      expect(output.open_by_severity).toEqual({ critical: 0, serious: 1, moderate: 0, minor: 0 });
    }
  });

  it('returns page candidates when page_url matches several pages', async () => {
    vi.mocked(loadSiteDetail).mockResolvedValue({
      ok: true,
      value: detail({
        pages: [
          { id: 'p1', url: 'https://acme.test/blog/news', created_at: '2026-01-01T00:00:00Z' },
          { id: 'p2', url: 'https://acme.test/blog/events', created_at: '2026-01-01T00:00:00Z' },
          { id: 'p3', url: 'https://acme.test/', created_at: '2026-01-01T00:00:00Z' },
        ],
      }),
    });
    await ready();
    const output = await callToolJson<{ page_candidates: string[] }>('get_site_status', { site: 'Acme Shop', page_url: 'blog' });
    expect(output.page_candidates).toEqual(['/blog/news', '/blog/events']);
  });

  it('lists monitored pages when page_url matches nothing', async () => {
    await ready();
    const response = await callTool('get_site_status', { site: 'Acme Shop', page_url: '/pricing' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain('Monitored pages: /, /contact.');
  });

  it('pages 300 issues and stays within the output budget', async () => {
    const issues = Array.from({ length: 300 }, (_, i) =>
      issue(i, { title: `A very long issue title that describes the problem in detail, number ${i}`.repeat(2) }),
    );
    vi.mocked(loadSiteDetail).mockResolvedValue({ ok: true, value: detail({ issues }) });
    await ready();
    const text = parseToolText(await callTool('get_site_status', { site: 'Acme Shop', page: 2 }));
    expect(text.length).toBeLessThanOrEqual(1500);
    const output = JSON.parse(text) as StatusOutput;
    expect(output.total_count).toBe(300);
    expect(output.page).toBe(2);
    expect(output.page_size).toBe(5);
    expect(output.next_page).toBe(3);
    expect(output.items.length).toBeGreaterThan(0);
  });

  it('reports a scan in progress and falls back to the latest full scan', async () => {
    vi.mocked(loadSiteDetail).mockResolvedValue({
      ok: true,
      value: detail({ runs: [run({ id: 'run-2', status: 'running', completed_at: null }), run({ id: 'run-3', trigger: 'recheck' })] }),
    });
    vi.mocked(loadLatestFullScan).mockResolvedValue({ ok: true, value: run({ trigger: 'initial', open_issues: 9 }) });
    await ready();
    const output = await callToolJson<StatusOutput>('get_site_status', { site: 'Acme Shop' });
    expect(output.scan_in_progress).toBe(true);
    expect(output.latest_full_scan).toMatchObject({ trigger: 'initial', open_issues: 9 });
    expect(vi.mocked(loadLatestFullScan)).toHaveBeenCalledWith(acme.id);
  });

  it('returns a null latest scan before the first scan finishes', async () => {
    vi.mocked(loadSiteDetail).mockResolvedValue({
      ok: true,
      value: detail({
        runs: [run({ status: 'queued', trigger: 'initial', completed_at: null })],
        issues: [],
        latestResults: [result('page-home', 'https://acme.test/', null)],
      }),
    });
    await ready();
    const output = await callToolJson<StatusOutput>('get_site_status', { site: 'Acme Shop' });
    expect(output.scan_in_progress).toBe(true);
    expect(output.latest_full_scan).toBeNull();
    expect(output.items).toEqual([]);
    expect(output.pages[0]).toEqual({ path: '/', score: null, open_issues: 0 });
  });

  it('passes the service message through on failure', async () => {
    vi.mocked(loadSiteDetail).mockResolvedValue({ ok: false, message: 'Monitor is not enabled for this account.' });
    await ready();
    const response = await callTool('get_site_status', { site: 'Acme Shop' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toBe('Monitor is not enabled for this account.');
  });
});
