import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { getMonitorSiteLimit, listSites, loadLatestFullScan } from '../../../services/monitor.service';
import { useListMonitoredSitesTool } from './listMonitoredSites';
import { run, site } from './testUtils';

vi.mock('../../../services/monitor.service', () => ({
  listSites: vi.fn(),
  getMonitorSiteLimit: vi.fn(),
  loadLatestFullScan: vi.fn(),
  loadSiteDetail: vi.fn(),
  isRunActive: (r?: { status: string }) => r?.status === 'queued' || r?.status === 'running',
}));

function Tools({ enabled = true }: { enabled?: boolean }) {
  useListMonitoredSitesTool(enabled);
  return null;
}

const acme = site('Acme', 'https://acme.test');
const shop = site('Shop', 'https://shop.test', { paused: true });

describe('list_monitored_sites', () => {
  beforeEach(() => {
    installModelContext();
    vi.mocked(listSites).mockResolvedValue({ ok: true, value: [acme, shop] });
    vi.mocked(getMonitorSiteLimit).mockResolvedValue({ ok: true, value: 3 });
    vi.mocked(loadLatestFullScan).mockImplementation(async (id) => ({ ok: true, value: id === acme.id ? run({ open_issues: 7 }) : null }));
  });

  afterEach(() => {
    uninstallModelContext();
    vi.clearAllMocks();
  });

  it('is not registered without Monitor access', async () => {
    render(<Tools enabled={false} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getTool('list_monitored_sites')).toBeUndefined();
  });

  it('is registered as a read-only tool that returns untrusted content', async () => {
    render(<Tools />);
    await waitFor(() => expect(getTool('list_monitored_sites')).toBeDefined());
    expect(getTool('list_monitored_sites')?.annotations).toEqual({ readOnlyHint: true, untrustedContentHint: true });
  });

  it('summarizes each site with its latest full scan and the site limit', async () => {
    render(<Tools />);
    await waitFor(() => expect(getTool('list_monitored_sites')).toBeDefined());
    const output = await callToolJson<Record<string, unknown>>('list_monitored_sites', {});
    expect(output).toEqual({
      site_count: 2,
      site_limit: 3,
      items: [
        { name: 'Acme', origin: 'https://acme.test', paused: false, last_scan_at: '2026-05-01T00:05:00Z', open_issues: 7 },
        { name: 'Shop', origin: 'https://shop.test', paused: true, last_scan_at: null, open_issues: null },
      ],
      total_count: 2,
      page: 1,
      page_size: 10,
      next_page: null,
    });
    expect(JSON.stringify(output)).not.toContain('site-');
  });

  it('reports a null site limit as no cap', async () => {
    vi.mocked(getMonitorSiteLimit).mockResolvedValue({ ok: true, value: null });
    render(<Tools />);
    await waitFor(() => expect(getTool('list_monitored_sites')).toBeDefined());
    const output = await callToolJson<{ site_limit: number | null }>('list_monitored_sites');
    expect(output.site_limit).toBeNull();
  });

  it('pages long site lists and stays within the output budget', async () => {
    const many = Array.from({ length: 25 }, (_, i) => site(`Site ${i}`, `https://site-${i}.example.test`));
    vi.mocked(listSites).mockResolvedValue({ ok: true, value: many });
    vi.mocked(getMonitorSiteLimit).mockResolvedValue({ ok: true, value: null });
    render(<Tools />);
    await waitFor(() => expect(getTool('list_monitored_sites')).toBeDefined());
    const response = await callTool('list_monitored_sites', { page: 2 });
    const text = parseToolText(response);
    expect(text.length).toBeLessThanOrEqual(1500);
    const output = JSON.parse(text) as { page: number; next_page: number | null; items: unknown[] };
    expect(output.page).toBe(2);
    expect(output.next_page).toBe(3);
    expect(vi.mocked(loadLatestFullScan)).toHaveBeenCalledTimes(10);
  });

  it('passes the service message through on failure', async () => {
    vi.mocked(listSites).mockResolvedValue({ ok: false, message: 'Sign in to use Monitor.' });
    render(<Tools />);
    await waitFor(() => expect(getTool('list_monitored_sites')).toBeDefined());
    const response = await callTool('list_monitored_sites');
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toBe('Sign in to use Monitor.');
  });

  it('hides unexpected errors behind a generic message', async () => {
    vi.mocked(listSites).mockRejectedValue(new Error('relation "sites" does not exist'));
    render(<Tools />);
    await waitFor(() => expect(getTool('list_monitored_sites')).toBeDefined());
    const response = await callTool('list_monitored_sites');
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).not.toContain('relation');
  });
});
