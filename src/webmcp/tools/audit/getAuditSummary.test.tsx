import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../../contexts/AuthContext';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { checkToolBudget } from '../../lib/budgets';
import { MAX_OUTPUT_CHARS } from '../../lib/toolOutput';
import type { AuditRow } from './auditData';
import { getAuditSummaryTool, useGetAuditSummaryTool } from './getAuditSummary';

const supabaseMocks = vi.hoisted(() => {
  const state: { rows: unknown[]; violations: unknown[]; violationsError: unknown } = {
    rows: [],
    violations: [],
    violationsError: null,
  };
  // The extracted audit history service forwards both reads to the client.
  const auditsAbort = vi.fn(() => Promise.resolve({ data: state.rows, error: null }));
  const auditsChain = {
    select: vi.fn(() => ({ eq: vi.fn(() => ({ order: vi.fn(() => ({ limit: vi.fn(() => ({ abortSignal: auditsAbort })) })) })) })),
  };
  // violations: select → eq → abortSignal
  const violationsEq = vi.fn(() => ({
    abortSignal: vi.fn(() => Promise.resolve({ data: state.violations, error: state.violationsError })),
  }));
  const violationsChain = { select: vi.fn(() => ({ eq: violationsEq })) };
  const from = vi.fn((table: string) => (table === 'violations' ? violationsChain : auditsChain));
  return { state, from, violationsEq };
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
  useGetAuditSummaryTool();
  return null;
}

let seq = 0;
/** One desktop + mobile run for `url`, with distinct row IDs. */
function run(url: string, day: string): AuditRow[] {
  seq += 1;
  const session = `aaaaaaaa-bbbb-cccc-dddd-${String(seq).padStart(12, '0')}`;
  const base = {
    url_scanned: url,
    performance_score: 88,
    best_practices_score: 95,
    seo_score: 90,
    created_at: `2026-05-${day}T10:00:00Z`,
    audit_session_id: session,
  };
  return [
    { ...base, id: `d0000000-0000-0000-0000-${String(seq).padStart(12, '0')}`, device_type: 'desktop', accessibility_score: 72 },
    { ...base, id: `m0000000-0000-0000-0000-${String(seq).padStart(12, '0')}`, device_type: 'mobile', accessibility_score: 60 },
  ];
}

function violation(severity: string, title: string, wcag = '1.1.1') {
  return { title, severity, wcag_guideline: wcag };
}

interface Summary {
  status: 'ok';
  url: string;
  audited_at: string;
  device: string;
  scores: Record<string, number | null>;
  issue_counts: Record<string, number>;
  total_issues: number;
  top_issues: { severity: string; title: string; wcag: string | null }[];
}

interface Ambiguous {
  status: 'ambiguous';
  message: string;
  candidates: { url: string; audited_at: string }[];
}

async function renderTool(state: 'guest' | 'anonymous' | 'registered' = 'anonymous') {
  setAuth(state);
  render(<Harness />);
  await waitFor(() => expect(getTool('get_audit_summary')).toBeDefined());
}

beforeEach(() => {
  installModelContext();
  supabaseMocks.state.rows = [];
  supabaseMocks.state.violations = [];
  supabaseMocks.state.violationsError = null;
  supabaseMocks.from.mockClear();
  supabaseMocks.violationsEq.mockClear();
});

afterEach(() => {
  uninstallModelContext();
});

describe('get_audit_summary', () => {
  it('fits the description and parameter budgets', () => {
    expect(checkToolBudget(getAuditSummaryTool)).toEqual([]);
  });

  it('is read-only and marks its output as untrusted', () => {
    expect(getAuditSummaryTool.annotations).toEqual({ readOnlyHint: true, untrustedContentHint: true });
  });

  it('is not registered without a session', async () => {
    setAuth('guest');
    render(<Harness />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(getTool('get_audit_summary')).toBeUndefined();
  });

  it('summarizes the latest audit for anonymous sessions, using desktop results', async () => {
    supabaseMocks.state.rows = [...run('https://acme-bakery.com/', '02'), ...run('https://old.example.com/', '01')];
    supabaseMocks.state.violations = [
      violation('minor', 'Minor thing'),
      violation('critical', 'Images lack alt text'),
      violation('serious', 'Low contrast', '1.4.3'),
      violation('critical', 'Form fields lack labels', '1.3.1'),
    ];
    await renderTool('anonymous');

    const result = await callToolJson<Summary>('get_audit_summary', {});

    expect(supabaseMocks.from).toHaveBeenCalledWith('violations');
    expect(supabaseMocks.violationsEq).toHaveBeenCalledWith('audit_id', expect.stringMatching(/^d0/));
    expect(result).toEqual({
      status: 'ok',
      url: 'https://acme-bakery.com/',
      audited_at: '2026-05-02',
      device: 'desktop',
      scores: { accessibility: 72, performance: 88, best_practices: 95, seo: 90 },
      issue_counts: { critical: 2, serious: 1, moderate: 0, minor: 1 },
      total_issues: 4,
      top_issues: [
        { severity: 'critical', title: 'Images lack alt text', wcag: '1.1.1' },
        { severity: 'critical', title: 'Form fields lack labels', wcag: '1.3.1' },
        { severity: 'serious', title: 'Low contrast', wcag: '1.4.3' },
        { severity: 'minor', title: 'Minor thing', wcag: '1.1.1' },
      ],
    });
  });

  it('treats "latest" like an empty phrase', async () => {
    supabaseMocks.state.rows = [...run('https://new.example.com/', '03'), ...run('https://old.example.com/', '01')];
    await renderTool();
    const result = await callToolJson<Summary>('get_audit_summary', { audit: 'latest' });
    expect(result.url).toBe('https://new.example.com/');
  });

  it('picks the newest run for a phrase that matches one address, ignoring scheme and www', async () => {
    supabaseMocks.state.rows = [
      ...run('https://other.example.com/', '05'),
      ...run('https://www.acme.com/', '04'),
      ...run('https://www.acme.com/', '01'),
    ];
    await renderTool('registered');
    const result = await callToolJson<Summary>('get_audit_summary', { audit: 'HTTP://ACME.com' });
    expect(result).toMatchObject({ status: 'ok', url: 'https://www.acme.com/', audited_at: '2026-05-04' });
  });

  it('returns candidates when the phrase matches several addresses', async () => {
    supabaseMocks.state.rows = [
      ...run('https://shop.acme.com/', '01'),
      ...run('https://acme.com/', '01'),
      ...run('https://shop.acme.com/', '01'),
    ];
    await renderTool();

    const result = await callToolJson<Ambiguous>('get_audit_summary', { audit: 'acme' });

    expect(result.status).toBe('ambiguous');
    expect(result.message).toContain('Ask which one');
    expect(result.candidates.map((c) => c.url)).toEqual(['https://shop.acme.com/', 'https://acme.com/']);
    expect(supabaseMocks.from).not.toHaveBeenCalledWith('violations');
  });

  it('selects the address that matches the phrase exactly', async () => {
    supabaseMocks.state.rows = [...run('https://shop.acme.com/', '02'), ...run('https://acme.com/', '01')];
    await renderTool();
    const shop = await callToolJson<Summary>('get_audit_summary', { audit: 'shop.acme.com' });
    expect(shop.url).toBe('https://shop.acme.com/');
    const root = await callToolJson<Summary>('get_audit_summary', { audit: 'acme.com' });
    expect(root.url).toBe('https://acme.com/');
  });

  it('lists audited addresses when nothing matches', async () => {
    supabaseMocks.state.rows = [...run('https://a.example.com/', '02'), ...run('https://b.example.com/', '01')];
    await renderTool();
    const response = await callTool('get_audit_summary', { audit: 'zebra' });
    expect(response.isError).toBe(true);
    const text = parseToolText(response);
    expect(text).toContain('No audited address matches "zebra"');
    expect(text).toContain('https://a.example.com/');
    expect(text).toContain('https://b.example.com/');
  });

  it('explains when there are no audits yet', async () => {
    await renderTool();
    const response = await callTool('get_audit_summary', {});
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain("You haven't run any audits yet");
  });

  it('stays within the output budget for 200 findings', async () => {
    supabaseMocks.state.rows = run('https://acme.com/', '02');
    const severities = ['minor', 'moderate', 'serious', 'critical'];
    supabaseMocks.state.violations = Array.from({ length: 200 }, (_, i) =>
      violation(severities[i % 4], `Issue ${i} `.repeat(30))
    );
    await renderTool();

    const text = parseToolText(await callTool('get_audit_summary', {}));
    const result = JSON.parse(text) as Summary;
    expect(text.length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS);
    expect(result.total_issues).toBe(200);
    expect(result.issue_counts).toEqual({ critical: 50, serious: 50, moderate: 50, minor: 50 });
    expect(result.top_issues).toHaveLength(5);
    expect(result.top_issues.every((issue) => issue.severity === 'critical')).toBe(true);
    expect(result.top_issues.every((issue) => issue.title.length <= 120)).toBe(true);
  });

  it('strips HTML from issue titles and never returns IDs', async () => {
    supabaseMocks.state.rows = run('https://acme.com/', '02');
    supabaseMocks.state.violations = [
      violation('critical', '<img src=x onerror="alert(1)">Images <b>lack</b> alt text<script>evil()</script>'),
    ];
    await renderTool();

    const text = parseToolText(await callTool('get_audit_summary', {}));
    const result = JSON.parse(text) as Summary;
    expect(result.top_issues[0].title).not.toMatch(/[<>]/);
    expect(result.top_issues[0].title).toContain('Images lack alt text');
    expect(text).not.toMatch(UUID);
    expect(text).not.toContain('"id"');
  });

  it('reports a violations load failure without leaking details', async () => {
    supabaseMocks.state.rows = run('https://acme.com/', '02');
    supabaseMocks.state.violationsError = { message: 'permission denied for table violations' };
    await renderTool();
    const response = await callTool('get_audit_summary', {});
    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toContain('could not be loaded');
    expect(parseToolText(response)).not.toContain('permission denied');
  });
});
