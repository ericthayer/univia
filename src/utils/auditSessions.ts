/** The fields needed to group audit rows into runs. */
export interface SessionAuditRow {
  id: string;
  audit_session_id?: string | null;
  device_type?: string | null;
}

/** One audit run: its representative row plus the ids of every row in the run. */
export type AuditRun<T> = T & {
  /** Ids of all device rows in the run (the representative row included). */
  memberIds: string[];
};

/**
 * Collapses per-device audit rows into one row per audit run.
 *
 * A run writes one `accessibility_audits` row per device (mobile + desktop)
 * sharing an `audit_session_id`. Legacy rows with no session id are runs of
 * their own (keyed by `id`). Each run is represented by its desktop row, or
 * its first row when there is no desktop result, and carries `memberIds` so
 * per-row state such as pins can be read for the whole run. Runs keep the
 * order in which their first row appears, so newest-first input gives
 * newest-first runs.
 */
export function groupAuditsBySession<T extends SessionAuditRow>(audits: readonly T[]): AuditRun<T>[] {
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

  return Array.from(sessions.values(), (rows) => {
    const representative = rows.find((row) => row.device_type === 'desktop') ?? rows[0];
    return { ...representative, memberIds: rows.map((row) => row.id) };
  });
}

/** The row ids a run's pin covers: every member row, or just its own id when ungrouped. */
export function runRowIds(run: { id: string; memberIds?: readonly string[] }): readonly string[] {
  return run.memberIds && run.memberIds.length > 0 ? run.memberIds : [run.id];
}

/** A run counts as pinned when any of its device rows is pinned. */
export function isRunPinned(run: { id: string; memberIds?: readonly string[] }, pinnedIds: ReadonlySet<string>): boolean {
  return runRowIds(run).some((id) => pinnedIds.has(id));
}
