import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccessibilityAudit } from '../types';

const limit = vi.fn();
vi.mock('../services/supabaseClient', () => {
  const chain = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    limit: (...args: unknown[]) => limit(...args),
  };
  return { supabase: { from: () => chain } };
});

import { useUserAudits } from './useUserAudits';

function row(
  id: string,
  session: string | undefined,
  device: 'mobile' | 'desktop',
  accessibility: number,
  createdAt: string
): AccessibilityAudit {
  return {
    id,
    business_id: '',
    url_scanned: 'https://example.com/',
    performance_score: 80,
    accessibility_score: accessibility,
    best_practices_score: 90,
    seo_score: 100,
    device_type: device,
    audit_session_id: session,
    created_at: createdAt,
  };
}

// Newest first, as the query orders them.
const rows: AccessibilityAudit[] = [
  row('run1-mobile', 'session-1', 'mobile', 70, '2026-12-05T12:00:01Z'),
  row('run1-desktop', 'session-1', 'desktop', 90, '2026-12-05T12:00:00Z'),
  row('legacy', undefined, 'mobile', 80, '2026-11-01T12:00:00Z'),
];

describe('useUserAudits', () => {
  beforeEach(() => {
    limit.mockReset();
    limit.mockResolvedValue({ data: rows, error: null });
  });

  it('lists one row per audit run: the desktop row of a session, plus legacy rows with no session', async () => {
    const { result } = renderHook(() => useUserAudits({ userId: 'user-1' }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.metrics.auditRuns.map((a) => a.id)).toEqual(['run1-desktop', 'legacy']);
  });

  it('keeps counts and averages per device result, like the Site Audit page', async () => {
    const { result } = renderHook(() => useUserAudits({ userId: 'user-1' }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const { metrics } = result.current;

    expect(metrics.totalAudits).toBe(3);
    expect(metrics.averageScores.accessibility).toBe(80);
    expect(metrics.mobileAverages).toMatchObject({ count: 2, accessibility: 75 });
    expect(metrics.desktopAverages).toMatchObject({ count: 1, accessibility: 90 });
    expect(metrics.latestAudit?.id).toBe('run1-mobile');
  });
});
