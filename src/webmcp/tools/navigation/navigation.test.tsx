import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkToolBudget } from '../../lib/budgets';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { accessError, availableDestinations, DESTINATION_NAMES, destinationForPath } from './destinations';
import { describePage, getPageContextTool } from './getPageContext';
import { useNavigationTools } from './index';
import { navigateToPageTool } from './navigateToPage';

const auth = vi.hoisted(() => ({
  state: { user: null as { id: string; is_anonymous: boolean } | null, isRegistered: false },
  monitor: false,
}));

vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ ...auth.state, isAnonymous: Boolean(auth.state.user?.is_anonymous), loading: false }),
}));
vi.mock('../../../hooks/useMonitorNavAccess', () => ({ useMonitorNavAccess: () => auth.monitor }));

function signIn(kind: 'none' | 'guest' | 'registered', monitor = false): void {
  auth.state =
    kind === 'none'
      ? { user: null, isRegistered: false }
      : { user: { id: 'u1', is_anonymous: kind === 'guest' }, isRegistered: kind === 'registered' };
  auth.monitor = monitor;
}

function Harness() {
  useNavigationTools();
  const location = useLocation();
  return <output data-testid="path">{location.pathname}</output>;
}

function renderAt(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Harness />
    </MemoryRouter>,
  );
}

async function ready() {
  await waitFor(() => {
    expect(getTool('navigate_to_page')).toBeDefined();
    expect(getTool('get_page_context')).toBeDefined();
  });
}

const NONE = { hasSession: false, isRegistered: false, monitorAccess: false };
const GUEST = { hasSession: true, isRegistered: false, monitorAccess: false };
const REGISTERED = { hasSession: true, isRegistered: true, monitorAccess: false };
const MONITOR = { hasSession: true, isRegistered: true, monitorAccess: true };

describe('navigation tool definitions', () => {
  it('fit the budgets and annotations', () => {
    expect(checkToolBudget(navigateToPageTool)).toEqual([]);
    expect(checkToolBudget(getPageContextTool)).toEqual([]);
    expect(navigateToPageTool).not.toHaveProperty('annotations');
    expect(getPageContextTool.annotations).toEqual({ readOnlyHint: true });
  });

  it('expose no admin or token routes', () => {
    expect(navigateToPageTool.inputSchema.properties.destination.enum).toEqual(DESTINATION_NAMES);
    expect(DESTINATION_NAMES.join(' ')).not.toMatch(/admin|signup|reset|verify|shared|unsubscribe|callback/);
  });
});

describe('access gates', () => {
  it('apply session, registered and monitor gates', () => {
    expect(accessError('help', NONE)).toBeNull();
    expect(accessError('audit', NONE)).toMatch(/still starting/);
    expect(accessError('audit', GUEST)).toBeNull();
    expect(accessError('checklist', GUEST)).toMatch(/sign_in/);
    expect(accessError('checklist', REGISTERED)).toBeNull();
    expect(accessError('monitor', GUEST)).toMatch(/sign_in/);
    expect(accessError('monitor', REGISTERED)).toMatch(/pricing/);
    expect(accessError('monitor_record', MONITOR)).toBeNull();
  });

  it('list only reachable destinations', () => {
    expect(availableDestinations(GUEST)).not.toContain('settings');
    expect(availableDestinations(REGISTERED)).toContain('settings');
    expect(availableDestinations(REGISTERED)).not.toContain('monitor');
    expect(availableDestinations(MONITOR)).toEqual(DESTINATION_NAMES);
  });

  it('match paths, ignoring a trailing slash', () => {
    expect(destinationForPath('/')).toBe('dashboard');
    expect(destinationForPath('/monitor/statement/')).toBe('monitor_statement');
    expect(destinationForPath('/audit/123')).toBeUndefined();
  });

  it('describe unknown pages generically', () => {
    expect(describePage('/audit/123', GUEST)).toMatchObject({ path: '/audit/123', title: 'Univia' });
  });
});

describe('useNavigationTools', () => {
  beforeEach(() => {
    installModelContext();
    signIn('guest');
  });
  afterEach(() => {
    uninstallModelContext();
  });

  it('navigates to a public page and resolves after the route changes', async () => {
    renderAt('/');
    await ready();
    // navigate() runs synchronously inside execute, so a sync act() flushes the route change.
    let pending!: Promise<unknown>;
    act(() => {
      pending = callToolJson('navigate_to_page', { destination: 'help' });
    });
    await expect(pending).resolves.toEqual({ path: '/help', title: 'Help Center' });
    expect(screen.getByTestId('path')).toHaveTextContent('/help');
  });

  it('registers search_help and rejects a too-short query', async () => {
    renderAt('/');
    await ready();
    await waitFor(() => expect(getTool('search_help')).toBeDefined());
    const found = await callToolJson<{ items: { title: string }[] }>('search_help', { query: 'alt text' });
    expect(found.items[0].title).toBe('Writing effective alt text');
    const response = await callTool('search_help', { query: 'a' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toMatch(/at least 2 characters/);
  });

  it('resolves immediately when already on the page', async () => {
    renderAt('/pricing');
    await ready();
    await expect(callToolJson('navigate_to_page', { destination: 'pricing' })).resolves.toEqual({ path: '/pricing', title: 'Pricing' });
  });

  it('tells a guest to sign in for a registered page and stays put', async () => {
    renderAt('/');
    await ready();
    const response = await callTool('navigate_to_page', { destination: 'checklist' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toMatch(/navigate to sign_in/);
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/);
  });

  it('points a registered user without Monitor to pricing', async () => {
    signIn('registered');
    renderAt('/');
    await ready();
    const response = await callTool('navigate_to_page', { destination: 'monitor' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toMatch(/pricing/);
  });

  it('opens Monitor for a user with access', async () => {
    signIn('registered', true);
    renderAt('/');
    await ready();
    let pending!: Promise<unknown>;
    act(() => {
      pending = callToolJson('navigate_to_page', { destination: 'monitor_record' });
    });
    await expect(pending).resolves.toEqual({ path: '/monitor/record', title: 'Compliance Record' });
    expect(screen.getByTestId('path')).toHaveTextContent('/monitor/record');
  });

  it('rejects an unknown destination', async () => {
    renderAt('/');
    await ready();
    const response = await callTool('navigate_to_page', { destination: '/admin/users' });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toMatch(/get_page_context/);
  });

  it('describes the current page with gates applied', async () => {
    signIn('none');
    renderAt('/help');
    await ready();
    const context = await callToolJson<{ title: string; available_destinations: string[]; actions: string[] }>('get_page_context');
    expect(context.title).toBe('Help Center');
    expect(context.actions.length).toBeGreaterThan(0);
    expect(context.available_destinations).toContain('sign_in');
    expect(context.available_destinations).not.toContain('audit');
  });
});
