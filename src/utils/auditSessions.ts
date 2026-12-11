/** The fields needed to group audit rows into runs. */
export interface SessionAuditRow {
  id: string;
  audit_session_id?: string | null;
  device_type?: string | null;
}

/**
 * Collapses per-device audit rows into one row per audit run.
 *
 * A run writes one `accessibility_audits` row per device (mobile + desktop)
 * sharing an `audit_session_id`. Legacy rows with no session id are runs of
 * their own (keyed by `id`). Each run is represented by its desktop row, or
 * its first row when there is no desktop result. Runs keep the order in which
 * their first row appears, so newest-first input gives newest-first runs.
 */
export function groupAuditsBySession<T extends SessionAuditRow>(audits: readonly T[]): T[] {
  const sessions = new Map<string, T[]>();
  for (const audit of audits) {
    const key = audit.audit_session_id || audit.id;
    const rows = sessions.get(key);
    if (rows) {
      rows.push(audit);
    } else {
      sessions.set(key, [audit]);
    }
  }

  return Array.from(sessions.values(), (rows) => rows.find((row) => row.device_type === 'desktop') ?? rows[0]);
}
