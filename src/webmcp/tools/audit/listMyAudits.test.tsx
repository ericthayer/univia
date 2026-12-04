import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../../contexts/AuthContext';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { checkToolBudget } from '../../lib/budgets';
import { MAX_OUTPUT_CHARS } from '../../lib/toolOutput';
import type { AuditRow } from './auditData';
import { listMyAuditsTool, useListMyAuditsTool } from './listMyAudits';

const supabaseMocks = vi.hoisted(() => {
  const state: { rows: unknown[]; error: unknown } = { rows: [], error: null };
  const abortSignal = vi.fn(() => Promise.resolve({ data: state.rows, error: state.error }));
  const limit = vi.fn(() => ({ abortSignal }));
  const order = vi.fn(() => ({ limit }));
  const eq = vi.fn(() => ({ order }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { state, from, select, eq, order, limit, abortSignal };
});

vi.mock('../../../services/supabaseClient', () => ({ supabase: { from: supabaseMocks.from } }));
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const mockedUseAuth = vi.mocked(useAuth);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function setAuth(state: 'guest' | 'anonymous' | 'registered') {
  const user = state === 'guest' ? null : { id: 'user-1', is_anonymous: state === 'anonymous' };
  mockedUseAuth.mockReturnValue({
    user,
    loading: false,
    isAnonymous: state === 'anonymous',
    isRegistered: state === 'registered',
  } as unknown as ReturnType<typeof useAuth>);
}

function Harness() {
  useListMyAuditsTool();
  return null;
}

let seq = 0;
function row(overrides: Partial<AuditRow>): AuditRow {
  seq += 1;
  return {
    id: `0000000${seq % 10}-1111-2222-3333-444444444444`,
    url_scanned: 'https://acme.com/',
    accessibility_score: 70,
    performance_score: 80,
    best_practices_score: 90,
    seo_score: 95,
    device_type: 'desktop',
    created_at: '2026-05-02T10:00:00.000Z',
    audit_session_id: null,
    ...overrides,
  };
}

/** Two rows (desktop + mobile) per run, newest first. */
function runs(count: number): AuditRow[] {
  return Array.from({ length: count }, (_, i) => {
    const day = String(28 - (i % 28)).padStart(2, '0');
    const session = `aaaaaaaa-bbbb-cccc-dddd-${String(i).padStart(12, '0')}`;
    return [
      row({ url_scanned: `https://site-${i}.example.com/`, device_type: 'mobile', accessibility_score: 50, created_at: `2026-04-${day}T10:00:00Z`, audit_session_id: session }),
      row({ url_scanned: `https://site-${i}.example.com/`, device_type: 'desktop', accessibility_score: 90, created_at: `2026-04-${day}T09:59:59Z`, audit_session_id: session }),
    ];
  }).flat();
}

interface ListResult {
  items: { url: string; audited_at: string; accessibility_score: number | null; devices: string[] }[];
  total_count: number;
  page: number;
  page_size: number;
  next_page: number | null;
}

beforeEach(() => {
  installModelContext();
  supabaseMocks.state.rows = [];
  supabaseMocks.state.error = null;
  supabaseMocks.from.mockClear();
  supabaseMocks.eq.mockClear();
  supabaseMocks.order.mockClear();
});

afterEach(() => {
  uninstallModelContext();
});

describe('list_my_audits', () => {
  it('fits the description and parameter budgets', () => {
    expect(checkToolBudget(listMyAuditsTool)).toEqual([]);
  });

  it('is read-only and marks its output as untrusted', () => {
    expect(listMyAuditsTool.annotations).toEqual({ readOnlyHint: true, untrustedContentHint: true });
  });

  it('is not registered for guests or anonymous sessions', async () => {
    setAuth('anonymous');
    render(<Harness />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(getTool('list_my_audits')).toBeUndefined();
  });

  it('lists runs newest first, one entry per run, using desktop scores', async () => {
    setAuth('registered');
    supabaseMocks.state.rows = runs(2);
    render(<Harness />);
    await waitFor(() => expect(getTool('list_my_audits')).toBeDefined());

    const result = await callToolJson<ListResult>('list_my_audits');

    expect(supabaseMocks.from).toHaveBeenCalledWith('accessibility_audits');
    expect(supabaseMocks.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(supabaseMocks.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(supabaseMocks.limit).toHaveBeenCalledWith(500);
    expect(supabaseMocks.abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(result.total_count).toBe(2);
    expect(result.items[0]).toEqual({
      url: 'https://site-0.example.com/',
      audited_at: '2026-04-28',
      accessibility_score: 90,
      devices: ['desktop', 'mobile'],
    });
    expect(result.items[1].url).toBe('https://site-1.example.com/');
  });

  it('treats rows without a session as separate runs', async () => {
    setAuth('registered');
    supabaseMocks.state.rows = [row({ device_type: 'mobile', accessibility_score: 40 }), row({ device_type: 'mobile' })];
    render(<Harness />);
    await waitFor(() => expect(getTool('list_my_audits')).toBeDefined());

    const result = await callToolJson<ListResult>('list_my_audits');
    expect(result.total_count).toBe(2);
    expect(result.items[0]).toMatchObject({ accessibility_score: 40, devices: ['mobile'] });
  });

  it('pages 10 runs at a time and stays within the output budget', async () => {
    setAuth('registered');
    supabaseMocks.state.rows = runs(23);
    render(<Harness />);
    await waitFor(() => expect(getTool('list_my_audits')).toBeDefined());

    const first = await callTool('list_my_audits');
    const firstText = parseToolText(first);
    const page1 = JSON.parse(firstText) as ListResult;
    expect(firstText.length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS);
    expect(page1).toMatchObject({ total_count: 23, page: 1, page_size: 10, next_page: 2 });
    expect(page1.items).toHaveLength(10);

    const last = await callToolJson<ListResult>('list_my_audits', { page: 3 });
    expect(last.items).toHaveLength(3);
    expect(last.next_page).toBeNull();
  });

  it('never returns row or session IDs', async () => {
    setAuth('registered');
    supabaseMocks.state.rows = runs(3);
    render(<Harness />);
    await waitFor(() => expect(getTool('list_my_audits')).toBeDefined());

    const text = parseToolText(await callTool('list_my_audits'));
    expect(text).not.toMatch(UUID);
    expect(text).not.toContain('"id"');
  });

  it('returns an empty list when nothing has been audited', async () => {
    setAuth('registered');
    render(<Harness />);
    await waitFor(() => expect(getTool('list_my_audits')).toBeDefined());

    const result = await callToolJson<ListResult>('list_my_audits');
    expect(result).toMatchObject({ items: [], total_count: 0, next_page: null });
  });

  it('explains a page past the end', async () => {
    setAuth('registered');
    supabaseMocks.state.rows = runs(3);
    render(<Harness />);
    await waitFor(() => expect(getTool('list_my_audits')).toBeDefined());

    const response = await callTool('list_my_audits', { page: 4 });
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain('The last page is 1');
  });

  it('reports a load failure without leaking details', async () => {
    setAuth('registered');
    supabaseMocks.state.error = { message: 'permission denied for table accessibility_audits' };
    render(<Harness />);
    await waitFor(() => expect(getTool('list_my_audits')).toBeDefined());

    const response = await callTool('list_my_audits');
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain('could not be loaded');
    expect(parseToolText(response)).not.toContain('permission denied');
  });
});
