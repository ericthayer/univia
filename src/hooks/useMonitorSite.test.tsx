import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changeAndWait } from '../webmcp/lib/dataEvents';
import { useMonitorSite } from './useMonitorSite';

const service = vi.hoisted(() => ({
  getMonitorAccess: vi.fn(),
  listSites: vi.fn(),
  loadSiteDetail: vi.fn(),
}));

vi.mock('../services/monitor.service', () => ({
  ...service,
  isRunActive: (run?: { status: string }) => run?.status === 'queued' || run?.status === 'running',
}));

const site = { id: 'site-1', name: 'Acme', origin: 'https://acme.com', paused: false, created_at: '2024-01-01' };
const detail = { pages: [], runs: [], latestResults: [], issues: [], events: [] };

describe('useMonitorSite data events', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    service.getMonitorAccess.mockResolvedValue({ ok: true, value: true });
    service.listSites.mockResolvedValue({ ok: true, value: [site] });
    service.loadSiteDetail.mockResolvedValue({ ok: true, value: detail });
  });

  it.each(['monitor-site', 'monitor-sites'] as const)('reloads quietly on %s and acknowledges', async (scope) => {
    const { result } = renderHook(() => useMonitorSite(null));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(service.loadSiteDetail).toHaveBeenCalledTimes(1);

    let refreshed = false;
    await act(async () => {
      refreshed = await changeAndWait(scope, 'Acme', 1000);
    });

    expect(refreshed).toBe(true);
    expect(service.loadSiteDetail).toHaveBeenCalledTimes(2);
    expect(result.current.state.status).toBe('ready');
  });

  it('ignores unrelated scopes', async () => {
    const { result } = renderHook(() => useMonitorSite(null));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));

    let refreshed = true;
    await act(async () => {
      refreshed = await changeAndWait('audits', undefined, 50);
    });

    expect(refreshed).toBe(false);
    expect(service.loadSiteDetail).toHaveBeenCalledTimes(1);
  });
});
