import { supabase } from '../../../services/supabaseClient';
import { toolError } from '../../lib/errors';

/** Most audit rows a tool reads at once (two rows per run: desktop and mobile). */
export const AUDIT_ROW_LIMIT = 500;

export interface AuditRow {
  id: string;
  url_scanned: string;
  accessibility_score: number | null;
  performance_score: number | null;
  best_practices_score: number | null;
  seo_score: number | null;
  device_type: 'mobile' | 'desktop' | null;
  created_at: string;
  audit_session_id: string | null;
}

/** One audit run: the desktop and mobile rows saved together. */
export interface AuditRun {
  url: string;
  createdAt: string;
  /** Desktop row when present, otherwise the first row of the run. */
  primary: AuditRow;
  devices: string[];
}

/** Reads the user's audit rows, newest first. RLS limits rows to the signed-in session. */
export async function fetchAuditRows(userId: string, signal: AbortSignal): Promise<AuditRow[]> {
  const { data, error } = await supabase
    .from('accessibility_audits')
    .select(
      'id, url_scanned, performance_score, accessibility_score, best_practices_score, seo_score, device_type, created_at, audit_session_id'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(AUDIT_ROW_LIMIT)
    .abortSignal(signal);
  if (error) throw toolError('Your audits could not be loaded right now. Try again in a moment.');
  return (data ?? []) as AuditRow[];
}

/** Groups rows (newest first) into runs, keeping the newest-first order. */
export function groupRuns(rows: readonly AuditRow[]): AuditRun[] {
  const runs = new Map<string, AuditRow[]>();
  for (const row of rows) {
    const key = row.audit_session_id || row.id;
    const group = runs.get(key);
    if (group) group.push(row);
    else runs.set(key, [row]);
  }
  return [...runs.values()].map((group) => {
    const primary = group.find((row) => row.device_type === 'desktop') ?? group[0];
    const devices = [...new Set(group.map((row) => row.device_type).filter((d): d is 'mobile' | 'desktop' => !!d))].sort();
    return { url: primary.url_scanned, createdAt: group[0].created_at, primary, devices };
  });
}

/** `2026-05-02T10:00:00Z` → `2026-05-02`. */
export function dateOnly(timestamp: string): string {
  return timestamp.slice(0, 10);
}
