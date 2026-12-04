import { useWebMCP } from 'use-webmcp-tool';
import { getMonitorSiteLimit, listSites, loadLatestFullScan } from '../../../services/monitor.service';
import { defineTool } from '../../lib/budgets';
import { fromMonitorResult, toolError, toolErrorMessage } from '../../lib/errors';
import { capOutput, paginate } from '../../lib/toolOutput';

const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    page: { type: 'integer', minimum: 1, description: 'Page of results, starting at 1 (optional)' },
  },
  additionalProperties: false,
} as const;

export const listMonitoredSitesTool = defineTool({
  name: 'list_monitored_sites',
  description:
    'Lists the websites the user monitors for accessibility issues, with when each was last scanned, its open issue count, and how many sites their plan allows. Use when the user asks how their sites are doing or which sites they monitor, or to find a site name before checking its status.',
  inputSchema: INPUT_SCHEMA,
  annotations: { readOnlyHint: true, untrustedContentHint: true },
});

export interface ListMonitoredSitesArgs {
  page?: number;
}

export interface MonitoredSiteSummary {
  name: string;
  origin: string;
  paused: boolean;
  /** When the latest completed full scan finished, or `null` before the first one. */
  last_scan_at: string | null;
  /** Open plus marked-fixed issues at the latest full scan, or `null` before the first one. */
  open_issues: number | null;
}

/** Reads the user's sites, the current page of summaries, and their plan's site limit. */
export async function listMonitoredSites({ page = 1 }: ListMonitoredSitesArgs, signal?: AbortSignal) {
  try {
    const [sites, siteLimit] = await Promise.all([listSites().then(fromMonitorResult), getMonitorSiteLimit().then(fromMonitorResult)]);
    if (signal?.aborted) throw toolError('The request was cancelled.');

    const pageOfSites = paginate(sites, page);
    const scans = await Promise.all(pageOfSites.items.map((site) => loadLatestFullScan(site.id).then(fromMonitorResult)));
    const items: MonitoredSiteSummary[] = pageOfSites.items.map((site, index) => ({
      name: site.name,
      origin: site.origin,
      paused: site.paused,
      last_scan_at: scans[index]?.completed_at ?? null,
      open_issues: scans[index]?.open_issues ?? null,
    }));

    return capOutput({ site_count: sites.length, site_limit: siteLimit, ...pageOfSites, items });
  } catch (error) {
    throw toolError(toolErrorMessage(error));
  }
}

/** Registers `list_monitored_sites` while `enabled` (the user has Monitor access). */
export function useListMonitoredSitesTool(enabled: boolean): void {
  useWebMCP<ListMonitoredSitesArgs>({
    ...listMonitoredSitesTool,
    execute: (args, { signal }) => listMonitoredSites(args ?? {}, signal),
    enabled,
  });
}
