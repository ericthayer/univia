import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { changeAndWait, emitDataChanged, useDataChanged, waitForRefresh } from './dataEvents';

describe('dataEvents', () => {
  it('runs the page handler and resolves once it acknowledges', async () => {
    let resolveReload: () => void = () => undefined;
    const handler = vi.fn(() => new Promise<void>((resolve) => { resolveReload = resolve; }));
    renderHook(() => useDataChanged('monitor-site', handler));

    let settled = false;
    const waiting = changeAndWait('monitor-site', 'Acme').then((value) => { settled = true; return value; });
    await vi.waitFor(() => expect(handler).toHaveBeenCalledWith({ scope: 'monitor-site', id: 'Acme' }));
    expect(settled).toBe(false);

    resolveReload();
    await expect(waiting).resolves.toBe(true);
  });

  it('ignores other scopes and times out when no page refreshes', async () => {
    const handler = vi.fn();
    renderHook(() => useDataChanged('audits', handler));
    const waiting = waitForRefresh('monitor-sites', 20);
    emitDataChanged('monitor-sites');
    await expect(waiting).resolves.toBe(false);
    expect(handler).not.toHaveBeenCalled();
  });

  it('still acknowledges when the handler fails', async () => {
    renderHook(() => useDataChanged('checklist', () => Promise.reject(new Error('boom'))));
    await expect(changeAndWait('checklist')).resolves.toBe(true);
  });

  it('stops listening after unmount', async () => {
    const handler = vi.fn();
    const { unmount } = renderHook(() => useDataChanged('audits', handler));
    unmount();
    await expect(changeAndWait('audits', undefined, 20)).resolves.toBe(false);
    expect(handler).not.toHaveBeenCalled();
  });

  it('resolves false when aborted', async () => {
    const controller = new AbortController();
    const waiting = waitForRefresh('audits', 5000, controller.signal);
    controller.abort();
    await expect(waiting).resolves.toBe(false);
  });
});
