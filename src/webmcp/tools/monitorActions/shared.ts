import { listSites, loadSiteDetail, type MonitorSite, type SiteDetail } from '../../../services/monitor.service';
import { changeAndWait } from '../../lib/dataEvents';
import { fromMonitorResult } from '../../lib/errors';
import { resolveSite } from '../../lib/resolveSite';

/** How long an action waits for the open Monitor page to refetch. */
export const REFRESH_TIMEOUT_MS = 3000;

/** Returned (not thrown) when a site query matches several sites, so the agent asks the user. */
export interface NeedsChoice {
  status: 'needs_choice';
  message: string;
  candidates: string[];
}

export type SiteWithDetail = { site: MonitorSite; detail: SiteDetail; choice?: never } | { choice: NeedsChoice; site?: never; detail?: never };

/**
 * Resolves `query` to one of the user's sites and loads its fresh detail.
 * Throws a ToolError when nothing matches or a service call fails.
 */
export async function loadSiteForAction(query: string): Promise<SiteWithDetail> {
  const sites = fromMonitorResult(await listSites());
  const resolved = resolveSite(query, sites);
  if (resolved.candidates) {
    return {
      choice: {
        status: 'needs_choice',
        message: 'Several sites match. Ask the user which one, then call again with its exact name.',
        candidates: resolved.candidates.map((site) => site.name),
      },
    };
  }
  const detail = fromMonitorResult(await loadSiteDetail(resolved.site.id));
  return { site: resolved.site, detail };
}

/** Tells the open Monitor page to refetch and waits for it (false if no page is open). */
export function refreshMonitorUi(site: MonitorSite, signal?: AbortSignal): Promise<boolean> {
  return changeAndWait('monitor-site', site.name, REFRESH_TIMEOUT_MS, signal);
}

/** The first 8 characters of a UUID, used to reference issues without exposing full IDs. */
export function shortId(id: string): string {
  return id.slice(0, 8).toLowerCase();
}
