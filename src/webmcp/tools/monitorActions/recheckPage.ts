import { useWebMCP } from 'use-webmcp-tool';
import { requestPageRecheck, type MonitorPage } from '../../../services/monitor.service';
import { defineTool } from '../../lib/budgets';
import { fromMonitorResult, toolError, toolErrorMessage } from '../../lib/errors';
import { capOutput } from '../../lib/toolOutput';
import { loadSiteForAction, refreshMonitorUi } from './shared';

const MAX_LISTED_PAGES = 10;

const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    site: { type: 'string', description: 'Site name or address, for example "Acme" or "acme.com"' },
    page_url: {
      type: 'string',
      description: 'Monitored page as a full address or a path, for example "https://acme.com/pricing" or "/pricing"',
    },
  },
  required: ['site', 'page_url'],
  additionalProperties: false,
} as const;

export const recheckPageTool = defineTool({
  name: 'recheck_page',
  description:
    'Re-scans one monitored page now, for example after the user fixed something on it. Does not use the daily extra full-site scan. Results take about a minute; check them with get_site_status. If the page is not found, the error lists the site\'s monitored pages.',
  inputSchema: INPUT_SCHEMA,
});

export interface RecheckPageArgs {
  site: string;
  page_url: string;
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function normalizePath(path: string): string {
  const lower = path.trim().toLowerCase().split(/[?#]/)[0];
  const withSlash = lower.startsWith('/') ? lower : `/${lower}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash;
}

function normalizeUrl(url: URL): string {
  return `${url.host.toLowerCase()}${normalizePath(url.pathname)}`;
}

/** Full URL, then exact path, then a unique partial path. Returns every candidate on a tie. */
export function matchPages(pages: readonly MonitorPage[], query: string): MonitorPage[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const parsed = parseUrl(trimmed) ?? (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(trimmed) ? parseUrl(`https://${trimmed}`) : null);
  const withUrls = pages.map((page) => ({ page, url: parseUrl(page.url) }));

  if (parsed) {
    const target = normalizeUrl(parsed);
    const exact = withUrls.filter(({ url }) => url && normalizeUrl(url) === target);
    if (exact.length) return exact.map(({ page }) => page);
  }

  const path = normalizePath(parsed ? parsed.pathname : trimmed);
  const byPath = withUrls.filter(({ url }) => url && normalizePath(url.pathname) === path);
  if (byPath.length) return byPath.map(({ page }) => page);

  if (path === '/') return [];
  const fragment = path.slice(1);
  return withUrls.filter(({ url }) => url && normalizePath(url.pathname).includes(fragment)).map(({ page }) => page);
}

function listPages(pages: readonly MonitorPage[]): string {
  const shown = pages.slice(0, MAX_LISTED_PAGES).map((page) => page.url);
  const more = pages.length > shown.length ? ` (and ${pages.length - shown.length} more)` : '';
  return `${shown.join(', ')}${more}`;
}

/** Requests a re-scan of one monitored page. */
export async function recheckPage({ site: query, page_url }: RecheckPageArgs, signal?: AbortSignal) {
  try {
    const loaded = await loadSiteForAction(query);
    if (loaded.choice) return loaded.choice;
    const { site, detail } = loaded;

    const matches = matchPages(detail.pages, page_url);
    if (matches.length === 0) {
      if (detail.pages.length === 0) throw toolError(`${site.name} has no monitored pages yet.`);
      throw toolError(`No monitored page on ${site.name} matches "${page_url}". Monitored pages: ${listPages(detail.pages)}.`);
    }
    if (matches.length > 1) {
      throw toolError(`"${page_url}" matches several pages on ${site.name}: ${listPages(matches)}. Use the full address.`);
    }
    if (signal?.aborted) throw toolError('The request was cancelled.');

    const [page] = matches;
    fromMonitorResult(await requestPageRecheck(page.id));
    const ui_refreshed = await refreshMonitorUi(site, signal);
    return capOutput({ status: 'requested', site: site.name, page_url: page.url, ui_refreshed });
  } catch (error) {
    throw toolError(toolErrorMessage(error));
  }
}

/** Registers `recheck_page` while `enabled` (the user has Monitor access). */
export function useRecheckPageTool(enabled: boolean): void {
  useWebMCP<RecheckPageArgs>({
    ...recheckPageTool,
    execute: (args, { signal }) => recheckPage(args, signal),
    enabled,
  });
}
