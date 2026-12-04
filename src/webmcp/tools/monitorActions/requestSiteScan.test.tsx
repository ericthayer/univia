import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { useDataChanged } from '../../lib/dataEvents';
import { acme, acmeShop, bakery, detail, run } from './fixtures';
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

const QUOTA = 'You can ask for one extra scan a day. Weekly scans still run on schedule.';

function Host({ onRefresh }: { onRefresh?: () => void }) {
  useMonitorActionTools();
  useDataChanged('monitor-site', () => onRefresh?.());
  return null;
}

// budgets.test.ts eagerly imports every tools/** module (tests included), where vi.mock does not apply.
const isEntryFile = expect.getState().testPath?.endsWith('monitorActions/requestSiteScan.test.tsx') ?? false;

describe.runIf(isEntryFile)('request_site_scan', () => {
  beforeEach(() => {
    installModelContext();
    mocks.access = true;
    mocks.listSites.mockResolvedValue({ ok: true, value: [acme, acmeShop, bakery] });
    mocks.loadSiteDetail.mockResolvedValue({ ok: true, value: detail() });
    mocks.requestSiteScan.mockResolvedValue({ ok: true, value: undefined });
  });

  afterEach(() => {
    uninstallModelContext();
    vi.clearAllMocks();
  });

  it('is consequential and registered only with Monitor access', () => {
    const { unmount } = render(<Host />);
    expect(getTool('request_site_scan')?.annotations).toMatchObject({ consequentialHint: true });
    unmount();
    mocks.access = false;
    render(<Host />);
    expect(getTool('request_site_scan')).toBeUndefined();
  });

  it('requests a scan and waits for the Monitor page to refresh', async () => {
    const onRefresh = vi.fn();
    render(<Host onRefresh={onRefresh} />);
    const result = await callToolJson<{ status: string; site: string; ui_refreshed: boolean }>('request_site_scan', { site: 'bakery' });
    expect(mocks.requestSiteScan).toHaveBeenCalledWith(bakery.id);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ status: 'requested', site: 'Bakery', ui_refreshed: true });
  });

  it('does not use the daily scan while one is already running', async () => {
    mocks.loadSiteDetail.mockResolvedValue({
      ok: true,
      value: detail({ runs: [run({ status: 'running', trigger: 'manual', pages_succeeded: 1, pages_failed: 1, pages_total: 4 })] }),
    });
    render(<Host />);
    const result = await callToolJson('request_site_scan', { site: 'bakery' });
    expect(mocks.requestSiteScan).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'already_running', run: { status: 'running', pages_done: 2, pages_total: 4 } });
  });

  it('passes the daily quota message through unchanged', async () => {
    mocks.requestSiteScan.mockResolvedValue({ ok: false, message: QUOTA });
    render(<Host />);
    const response = await callTool('request_site_scan', { site: 'bakery' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toBe(QUOTA);
  });

  it('asks which site when the name is ambiguous and takes no action', async () => {
    render(<Host />);
    const result = await callToolJson<{ status: string; candidates: string[] }>('request_site_scan', { site: 'acm' });
    expect(result.status).toBe('needs_choice');
    expect(result.candidates).toEqual(expect.arrayContaining(['Acme', 'Acme Shop']));
    expect(mocks.requestSiteScan).not.toHaveBeenCalled();
  });
});
