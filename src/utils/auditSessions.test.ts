import { describe, expect, it } from 'vitest';
import { groupAuditsBySession, isRunPinned, runRowIds } from './auditSessions';

const row = (id: string, session: string | null, device: 'mobile' | 'desktop') => ({
  id,
  audit_session_id: session,
  device_type: device,
});

describe('groupAuditsBySession', () => {
  it('collapses the mobile and desktop rows of one session into its desktop row', () => {
    const grouped = groupAuditsBySession([row('m1', 's1', 'mobile'), row('d1', 's1', 'desktop')]);
    expect(grouped.map((a) => a.id)).toEqual(['d1']);
  });

  it('keeps a legacy row with no session id as its own run', () => {
    const grouped = groupAuditsBySession([
      row('m1', 's1', 'mobile'),
      row('d1', 's1', 'desktop'),
      row('legacy', null, 'mobile'),
    ]);
    expect(grouped.map((a) => a.id)).toEqual(['d1', 'legacy']);
  });

  it('falls back to the first row when a session has no desktop result', () => {
    const grouped = groupAuditsBySession([row('m1', 's1', 'mobile'), row('m2', 's1', 'mobile')]);
    expect(grouped.map((a) => a.id)).toEqual(['m1']);
  });

  it('keeps runs in input order', () => {
    const grouped = groupAuditsBySession([
      row('m2', 's2', 'mobile'),
      row('d2', 's2', 'desktop'),
      row('m1', 's1', 'mobile'),
      row('d1', 's1', 'desktop'),
    ]);
    expect(grouped.map((a) => a.id)).toEqual(['d2', 'd1']);
  });
});

describe('run pins', () => {
  it('carries the ids of every device row on the run', () => {
    const [run] = groupAuditsBySession([row('m1', 's1', 'mobile'), row('d1', 's1', 'desktop')]);
    expect(run.memberIds).toEqual(['m1', 'd1']);
    expect(runRowIds(run)).toEqual(['m1', 'd1']);
  });

  it('treats a run as pinned when only its mobile row is pinned', () => {
    const [run] = groupAuditsBySession([row('m1', 's1', 'mobile'), row('d1', 's1', 'desktop')]);
    expect(isRunPinned(run, new Set(['m1']))).toBe(true);
    expect(isRunPinned(run, new Set(['d1']))).toBe(true);
    expect(isRunPinned(run, new Set(['other']))).toBe(false);
  });

  it('leaves legacy rows with no session id keyed by their own id', () => {
    const [run] = groupAuditsBySession([row('legacy', null, 'mobile')]);
    expect(run.memberIds).toEqual(['legacy']);
    expect(isRunPinned(run, new Set(['legacy']))).toBe(true);
    expect(isRunPinned(run, new Set(['m1']))).toBe(false);
    expect(runRowIds({ id: 'ungrouped' })).toEqual(['ungrouped']);
  });
});
