import { supabase } from './supabaseClient';

/** Two rows per audit run: desktop and mobile. */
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

export interface AuditViolationRow {
  title: string | null;
  severity: string | null;
  wcag_guideline: string | null;
}

/** Reads only the current user's rows; database RLS remains authoritative. */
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
  if (error) throw new Error('Your audits could not be loaded right now. Try again in a moment.');
  return (data ?? []) as AuditRow[];
}

/** Reads findings for an already-owned audit; RLS also scopes the findings. */
export async function fetchAuditViolations(auditId: string, signal: AbortSignal): Promise<AuditViolationRow[]> {
  const { data, error } = await supabase
    .from('violations')
    .select('title, severity, wcag_guideline')
    .eq('audit_id', auditId)
    .abortSignal(signal);
  if (error) throw new Error('The issues for this audit could not be loaded right now. Try again in a moment.');
  return (data ?? []) as AuditViolationRow[];
}
