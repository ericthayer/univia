import type { AuditRow } from '../../../services/auditHistory.service';

export { AUDIT_ROW_LIMIT, fetchAuditRows, type AuditRow } from '../../../services/auditHistory.service';

/** One audit run: the desktop and mobile rows saved together. */
export interface AuditRun {
  url: string;
  createdAt: string;
  /** Desktop row when present, otherwise the first row of the run. */
  primary: AuditRow;
  devices: string[];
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
