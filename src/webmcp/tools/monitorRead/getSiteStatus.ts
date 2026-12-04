import { useWebMCP } from 'use-webmcp-tool';
import {
  isRunActive,
  listSites,
  loadLatestFullScan,
  loadSiteDetail,
  type IssueSeverity,
  type IssueState,
  type MonitorIssue,
  type MonitorPage,
  type ScanRun,
} from '../../../services/monitor.service';
import { defineTool } from '../../lib/budgets';
import { fromMonitorResult, toolError, toolErrorMessage } from '../../lib/errors';
import { resolveSite } from '../../lib/resolveSite';
import { capOutput, paginate, truncate } from '../../lib/toolOutput';

/** Issues per page; each row carries a title and a path, so fewer than the default. */
export const ISSUES_PAGE_SIZE = 5;
/** Per-page rows returned (pages with the most open issues first). */
export const MAX_PAGE_ROWS = 5;

const STATUS_FILTERS = ['active', 'open', 'marked_fixed', 'resolved', 'all'] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

const SEVERITIES: readonly IssueSeverity[] = ['critical', 'serious', 'moderate', 'minor'];

const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    site: { type: 'string', minLength: 1, description: 'Site name, origin or hostname, e.g. "Acme Shop" or "acme.com"' },
    page_url: { type: 'string', minLength: 1, description: 'Only this monitored page, by path or full URL, e.g. "/pricing" (optional)' },
    status: {
      type: 'string',
      enum: STATUS_FILTERS,
      description: 'Issue filter: active (open or marked fixed, default), open, marked_fixed, resolved, or all',
    },
    page: { type: 'integer', minimum: 1, description: 'Page of issues, starting at 1 (optional)' },
  },
  required: ['site'],
  additionalProperties: false,
} as const;

export const getSiteStatusTool = defineTool({
  name: 'get_site_status',
  description:
    "Gets one monitored site's accessibility status: its latest full scan, open issues by severity, the pages with the most issues and a page of issues. Use when the user asks how a site is doing, what is wrong on a page, or which issues are open or fixed. Names the matching sites instead if the site is ambiguous.",
  inputSchema: INPUT_SCHEMA,
  annotations: { readOnlyHint: true, untrustedContentHint: true },
});

export interface GetSiteStatusArgs {
  site: string;
  page_url?: string;
  status?: StatusFilter;
  page?: number;
}

export interface SiteIssueSummary {
  /** Short reference accepted by update_issue_status; ties require clarification. */
  id: string;
  title: string;
  rule: string;
  severity: IssueSeverity;
  state: IssueState;
  /** Path of the page the issue was found on. */
  page: string;
  elements: number;
}

function isActive(issue: MonitorIssue): boolean {
  return issue.state === 'open' || issue.state === 'marked_fixed';
}

function matchesFilter(issue: MonitorIssue, filter: StatusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'active') return isActive(issue);
  return issue.state === filter;
}

/** The path (plus query) of a page URL, without a trailing slash except for the root. */
export function pathOf(url: string): string {
  let path: string;
  try {
    const parsed = new URL(url);
    path = `${parsed.pathname}${parsed.search}`;
  } catch {
    path = url.trim();
  }
  if (!path.startsWith('/')) path = `/${path}`;
  return path.length > 1 ? path.replace(/\/+$/, '') || '/' : path;
}

function queryPath(query: string): string {
  const trimmed = query.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return pathOf(trimmed);
  // "acme.com/pricing" → "/pricing"; "/pricing" or "pricing" → "/pricing".
  const withoutHost = /^[^/\s]+\.[^/\s]+\//.test(trimmed) ? trimmed.slice(trimmed.indexOf('/')) : trimmed;
  return pathOf(withoutHost);
}

type PageMatch = { page: MonitorPage; candidates?: never } | { page?: never; candidates: string[] };

function resolvePage(query: string, pages: readonly MonitorPage[]): PageMatch {
  const wanted = queryPath(query).toLowerCase();
  const exact = pages.filter((page) => pathOf(page.url).toLowerCase() === wanted);
  if (exact.length === 1) return { page: exact[0] };

  const partial = exact.length > 1 ? exact : pages.filter((page) => pathOf(page.url).toLowerCase().includes(wanted));
  if (partial.length === 1) return { page: partial[0] };
  if (partial.length > 1) return { candidates: partial.slice(0, 10).map((page) => truncate(pathOf(page.url), 80)) };

  if (pages.length === 0) throw toolError('This site has no monitored pages yet.');
  const known = pages.slice(0, 10).map((page) => truncate(pathOf(page.url), 80));
  const more = pages.length > known.length ? ` and ${pages.length - known.length} more` : '';
  throw toolError(`No monitored page matches "${truncate(query, 80)}". Monitored pages: ${known.join(', ')}${more}.`);
}

function latestFullScanIn(runs: readonly ScanRun[]): ScanRun | undefined {
  return runs.find((run) => run.status === 'completed' && run.trigger !== 'recheck');
}

function scanSummary(run: ScanRun) {
  return {
    completed_at: run.completed_at,
    trigger: run.trigger,
    pages_scanned: run.pages_succeeded,
    pages_failed: run.pages_failed,
    new_issues: run.new_issues,
    resolved_issues: run.resolved_issues,
    open_issues: run.open_issues,
  };
}

/** Reads one site's status: latest full scan, severity counts, worst pages and a page of issues. */
export async function getSiteStatus(args: GetSiteStatusArgs, signal?: AbortSignal) {
  try {
    const filter: StatusFilter = args.status ?? 'active';
    if (!STATUS_FILTERS.includes(filter)) {
      throw toolError(`Unknown status "${truncate(String(filter), 40)}". Use one of: ${STATUS_FILTERS.join(', ')}.`);
    }

    const sites = await listSites().then(fromMonitorResult);
    const match = resolveSite(args.site ?? '', sites);
    if (match.candidates) {
      return {
        message: 'Several sites match. Ask the user which one they mean.',
        candidates: match.candidates.slice(0, 10).map((site) => ({ name: truncate(site.name, 80), origin: site.origin })),
      };
    }
    const { site } = match;

    const detail = await loadSiteDetail(site.id).then(fromMonitorResult);
    if (signal?.aborted) throw toolError('The request was cancelled.');

    let pages = detail.pages;
    if (args.page_url) {
      const pageMatch = resolvePage(args.page_url, detail.pages);
      if (pageMatch.candidates) {
        return { message: 'Several pages match. Ask the user which one they mean.', page_candidates: pageMatch.candidates };
      }
      pages = [pageMatch.page];
    }
    const pageIds = new Set(pages.map((page) => page.id));
    const pathById = new Map(detail.pages.map((page) => [page.id, pathOf(page.url)]));
    const scoreById = new Map(detail.latestResults.map((result) => [result.page_id, result.accessibility_score]));
    const scopedIssues = detail.issues.filter((issue) => pageIds.has(issue.page_id));
    const activeIssues = scopedIssues.filter(isActive);

    const latestRun = latestFullScanIn(detail.runs) ?? (await loadLatestFullScan(site.id).then(fromMonitorResult)) ?? null;

    const openBySeverity = Object.fromEntries(
      SEVERITIES.map((severity) => [severity, activeIssues.filter((issue) => issue.severity === severity).length]),
    ) as Record<IssueSeverity, number>;

    const pageRows = pages
      .map((page) => ({
        path: truncate(pathOf(page.url), 80),
        score: scoreById.get(page.id) ?? null,
        open_issues: activeIssues.filter((issue) => issue.page_id === page.id).length,
      }))
      .sort((a, b) => b.open_issues - a.open_issues || a.path.localeCompare(b.path))
      .slice(0, MAX_PAGE_ROWS);

    const severityRank = (severity: IssueSeverity) => SEVERITIES.indexOf(severity);
    const issues: SiteIssueSummary[] = scopedIssues
      .filter((issue) => matchesFilter(issue, filter))
      .sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || b.element_count - a.element_count)
      .map((issue) => ({
        id: issue.id.slice(0, 8).toLowerCase(),
        title: truncate(issue.title, 100),
        rule: truncate(issue.rule_id, 40),
        severity: issue.severity,
        state: issue.state,
        page: truncate(pathById.get(issue.page_id) ?? '(removed page)', 60),
        elements: issue.element_count,
      }));

    return capOutput({
      site: { name: truncate(site.name, 80), origin: site.origin, paused: site.paused },
      scan_in_progress: isRunActive(detail.runs[0]),
      latest_full_scan: latestRun ? scanSummary(latestRun) : null,
      open_by_severity: openBySeverity,
      pages: pageRows,
      pages_total: pages.length,
      status_filter: filter,
      ...paginate(issues, args.page ?? 1, ISSUES_PAGE_SIZE),
    });
  } catch (error) {
    throw toolError(toolErrorMessage(error));
  }
}

/** Registers `get_site_status` while `enabled` (the user has Monitor access). */
export function useGetSiteStatusTool(enabled: boolean): void {
  useWebMCP<GetSiteStatusArgs>({
    ...getSiteStatusTool,
    execute: (args, { signal }) => getSiteStatus(args, signal),
    enabled,
  });
}
