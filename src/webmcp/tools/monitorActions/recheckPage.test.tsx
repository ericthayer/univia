import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { useDataChanged } from '../../lib/dataEvents';
import { acme, acmeShop, bakery, detail } from './fixtures';
import { useMonitorActionTools } from './index';

const mocks = vi.hoisted(() => ({
  access: true,
  listSites: vi.fn(),
  loadSiteDetail: vi.fn(),
  requestSiteScan: vi.fn(),
  requestPageRecheck: vi.fn(),
  markIssueFixed: vi.fn(),
  undoMarkFixed: vi.fn(),
}));

vi.mock('../../../hooks/useMonitorNavAccess', () => ({ useMonitorNavAccess: () => mocks.access }));
vi.mock('../../../services/monitor.service', () => ({
  listSites: mocks.listSites,
  loadSiteDetail: mocks.loadSiteDetail,
  requestSiteScan: mocks.requestSiteScan,
  requestPageRecheck: mocks.requestPageRecheck,
  markIssueFixed: mocks.markIssueFixed,
  undoMarkFixed: mocks.undoMarkFixed,
  isRunActive: (r: { status: string } | undefined) => r?.status === 'queued' || r?.status === 'running',
}));

function Host({ onRefresh }: { onRefresh?: () => void }) {
  useMonitorActionTools();
  useDataChanged('monitor-site', () => onRefresh?.());
  return null;
}

// budgets.test.ts eagerly imports every tools/** module (tests included), where vi.mock does not apply.
const isEntryFile = expect.getState().testPath?.endsWith('monitorActions/recheckPage.test.tsx') ?? false;

describe.runIf(isEntryFile)('recheck_page', () => {
  beforeEach(() => {
    installModelContext();
    mocks.access = true;
    mocks.listSites.mockResolvedValue({ ok: true, value: [acme, acmeShop, bakery] });
    mocks.loadSiteDetail.mockResolvedValue({ ok: true, value: detail() });
    mocks.requestPageRecheck.mockResolvedValue({ ok: true, value: 'run-2' });
  });

  afterEach(() => {
    uninstallModelContext();
    vi.clearAllMocks();
  });

  it('has no annotations and is registered only with Monitor access', () => {
    const { unmount } = render(<Host />);
    expect(getTool('recheck_page')?.annotations ?? {}).not.toHaveProperty('consequentialHint');
    unmount();
    mocks.access = false;
    render(<Host />);
    expect(getTool('recheck_page')).toBeUndefined();
  });

  it.each([
    ['a full URL', 'https://acme.com/pricing/'],
    ['a path', '/pricing'],
    ['a unique partial path', 'pric'],
    ['a host and path without a scheme', 'acme.com/pricing'],
  ])('matches the page by %s and waits for the refresh', async (_label, page_url) => {
    const onRefresh = vi.fn();
    render(<Host onRefresh={onRefresh} />);
    const result = await callToolJson('recheck_page', { site: 'Acme', page_url });
    expect(mocks.requestPageRecheck).toHaveBeenCalledWith('page-pricing');
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ status: 'requested', site: 'Acme', page_url: 'https://acme.com/pricing', ui_refreshed: true });
  });

  it('lists the matching pages when a partial path is ambiguous', async () => {
    render(<Host />);
    const response = await callTool('recheck_page', { site: 'Acme', page_url: 'blog' });
    expect(response.isError).toBe(true);
    const text = parseToolText(response) as string;
    expect(text).toContain('https://acme.com/blog/launch');
    expect(text).toContain('https://acme.com/blog/news');
    expect(mocks.requestPageRecheck).not.toHaveBeenCalled();
  });

  it('lists monitored pages when nothing matches', async () => {
    render(<Host />);
    const response = await callTool('recheck_page', { site: 'Acme', page_url: '/checkout' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain('Monitored pages: https://acme.com/,');
    expect(mocks.requestPageRecheck).not.toHaveBeenCalled();
  });

  it('passes service errors through unchanged', async () => {
    mocks.requestPageRecheck.mockResolvedValue({ ok: false, message: 'This page is already being checked.' });
    render(<Host />);
    const response = await callTool('recheck_page', { site: 'Acme', page_url: '/' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toBe('This page is already being checked.');
  });

  it('asks which site when the name is ambiguous and takes no action', async () => {
    render(<Host />);
    const result = await callToolJson<{ status: string }>('recheck_page', { site: 'acm', page_url: '/' });
    expect(result.status).toBe('needs_choice');
    expect(mocks.requestPageRecheck).not.toHaveBeenCalled();
  });
});
