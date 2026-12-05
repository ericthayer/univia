import { useWebMCP } from 'use-webmcp-tool';
import { isRunActive, requestSiteScan as requestScan } from '../../../services/monitor.service';
import { defineTool } from '../../lib/budgets';
import { fromMonitorResult, toolError, toolErrorMessage } from '../../lib/errors';
import { capOutput } from '../../lib/toolOutput';
import { loadSiteForAction, refreshMonitorUi } from './shared';

const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    site: { type: 'string', description: 'Site name or address, for example "Acme" or "acme.com"' },
  },
  required: ['site'],
  additionalProperties: false,
} as const;

export const requestSiteScanTool = defineTool({
  name: 'request_site_scan',
  description:
    'Starts an extra accessibility scan of all pages on a monitored site now, instead of waiting for the weekly scan. Uses the one extra scan the user gets each day, so confirm with the user first. If a scan is already running, reports its progress instead. Results take a few minutes; check them with get_site_status.',
  inputSchema: INPUT_SCHEMA,
  annotations: { consequentialHint: true },
});

export interface RequestSiteScanArgs {
  site: string;
}

/** Requests a manual scan unless one is already queued or running. */
export async function requestSiteScan({ site: query }: RequestSiteScanArgs, signal?: AbortSignal) {
  try {
    const loaded = await loadSiteForAction(query);
    if (loaded.choice) return loaded.choice;
    const { site, detail } = loaded;
    if (signal?.aborted) throw toolError('The request was cancelled.');

    const run = detail.runs[0];
    if (run && isRunActive(run)) {
      return capOutput({
        status: 'already_running',
        site: site.name,
        run: {
          status: run.status,
          trigger: run.trigger,
          pages_done: run.pages_succeeded + run.pages_failed,
          pages_total: run.pages_total,
        },
        note: 'A scan is already in progress, so no extra scan was used.',
      });
    }

    fromMonitorResult(await requestScan(site.id));
    const ui_refreshed = await refreshMonitorUi(site, signal);
    return capOutput({
      status: 'requested',
      site: site.name,
      ui_refreshed,
      note: 'Scans take a few minutes. Call get_site_status to see results.',
    });
  } catch (error) {
    throw toolError(toolErrorMessage(error));
  }
}

/** Registers `request_site_scan` while `enabled` (the user has Monitor access). */
export function useRequestSiteScanTool(enabled: boolean): void {
  useWebMCP<RequestSiteScanArgs>({
    ...requestSiteScanTool,
    execute: (args, { signal }) => requestSiteScan(args, signal),
    enabled,
  });
}
