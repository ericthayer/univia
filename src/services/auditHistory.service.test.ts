import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIT_ROW_LIMIT, fetchAuditRows, fetchAuditViolations } from './auditHistory.service';

const query = vi.hoisted(() => {
  const result: { data: unknown[] | null; error: unknown } = { data: [], error: null };
  const abortSignal = vi.fn(async () => result);
  const limit = vi.fn(() => ({ abortSignal }));
  const order = vi.fn(() => ({ limit }));
  const eq = vi.fn(() => ({ order, abortSignal }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { result, abortSignal, limit, order, eq, select, from };
});

vi.mock('./supabaseClient', () => ({ supabase: { from: query.from } }));

beforeEach(() => {
  vi.clearAllMocks();
  query.result.data = [];
  query.result.error = null;
});

describe('audit history service', () => {
  it('scopes and bounds audit reads and forwards cancellation', async () => {
    const signal = new AbortController().signal;
    expect(await fetchAuditRows('synthetic-user', signal)).toEqual([]);
    expect(query.from).toHaveBeenCalledWith('accessibility_audits');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'synthetic-user');
    expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(query.limit).toHaveBeenCalledWith(AUDIT_ROW_LIMIT);
    expect(query.abortSignal).toHaveBeenCalledWith(signal);
  });

  it('reads only findings for the selected audit and forwards cancellation', async () => {
    const signal = new AbortController().signal;
    expect(await fetchAuditViolations('synthetic-audit', signal)).toEqual([]);
    expect(query.from).toHaveBeenCalledWith('violations');
    expect(query.select).toHaveBeenCalledWith('title, severity, wcag_guideline');
    expect(query.eq).toHaveBeenCalledWith('audit_id', 'synthetic-audit');
    expect(query.abortSignal).toHaveBeenCalledWith(signal);
  });

  it.each([
    ['audits', fetchAuditRows],
    ['issues', fetchAuditViolations],
  ] as const)('returns safe actionable errors for %s', async (_label, fetcher) => {
    query.result.error = { message: 'private database detail' };
    await expect(fetcher('synthetic-id', new AbortController().signal)).rejects.toThrow('could not be loaded right now');
    await expect(fetcher('synthetic-id', new AbortController().signal)).rejects.not.toThrow('private database detail');
  });
});
