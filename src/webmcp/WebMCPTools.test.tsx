import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installModelContext, uninstallModelContext } from '../test/webmcp';
import { WebMCPTools } from './WebMCPTools';

const laneHooks = vi.hoisted(() => ({
  useNavigationTools: vi.fn(),
  useAuditTools: vi.fn(),
  useResourceTools: vi.fn(),
  useMonitorReadTools: vi.fn(),
  useMonitorActionTools: vi.fn(),
  useComplianceTools: vi.fn(),
}));

vi.mock('./tools/navigation', () => ({ useNavigationTools: laneHooks.useNavigationTools }));
vi.mock('./tools/audit', () => ({ useAuditTools: laneHooks.useAuditTools }));
vi.mock('./tools/resources', () => ({ useResourceTools: laneHooks.useResourceTools }));
vi.mock('./tools/monitorRead', () => ({ useMonitorReadTools: laneHooks.useMonitorReadTools }));
vi.mock('./tools/monitorActions', () => ({ useMonitorActionTools: laneHooks.useMonitorActionTools }));
vi.mock('./tools/compliance', () => ({ useComplianceTools: laneHooks.useComplianceTools }));

function renderWithApp() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <WebMCPTools />
      <main>App content</main>
    </MemoryRouter>,
  );
}

describe('WebMCPTools', () => {
  beforeEach(() => {
    Object.values(laneHooks).forEach((hook) => hook.mockClear());
  });

  afterEach(() => {
    uninstallModelContext();
    vi.useRealTimers();
  });

  it('renders nothing and registers no tools without WebMCP', () => {
    const { container } = renderWithApp();
    expect(screen.getByRole('main')).toHaveTextContent('App content');
    expect(container.innerHTML).toBe('<main>App content</main>');
    Object.values(laneHooks).forEach((hook) => expect(hook).not.toHaveBeenCalled());
  });

  it('calls every lane hook once WebMCP is available, without changing the page', () => {
    installModelContext();
    const { container } = renderWithApp();
    expect(container.innerHTML).toBe('<main>App content</main>');
    Object.values(laneHooks).forEach((hook) => expect(hook).toHaveBeenCalled());
  });

  it('registers tools when WebMCP is injected shortly after mount', () => {
    vi.useFakeTimers();
    renderWithApp();
    expect(laneHooks.useNavigationTools).not.toHaveBeenCalled();
    installModelContext();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    Object.values(laneHooks).forEach((hook) => expect(hook).toHaveBeenCalled());
  });

  it('stops checking after ten seconds', () => {
    vi.useFakeTimers();
    renderWithApp();
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    installModelContext();
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(laneHooks.useNavigationTools).not.toHaveBeenCalled();
  });
});
