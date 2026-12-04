import { useRef } from 'react';
import { useWebMCP } from 'use-webmcp-tool';
import { SEVERITIES, type Severity } from '../../../components/ui/violationSeverity';
import { useAuth } from '../../../contexts/AuthContext';
import { supabase } from '../../../services/supabaseClient';
import { defineTool } from '../../lib/budgets';
import { toolError } from '../../lib/errors';
import { capOutput, truncate } from '../../lib/toolOutput';
import { dateOnly, fetchAuditRows, groupRuns, type AuditRun } from './auditData';

export const getAuditSummaryTool = defineTool({
  name: 'get_audit_summary',
  description:
    "Summarizes one of the user's website audits: scores, how many issues of each severity, and the five most serious issues. Use after an audit has run or when the user asks how a site did. Give part of the address to pick an audit; leave it empty for the most recent.",
  inputSchema: {
    type: 'object',
    properties: {
      audit: {
        type: 'string',
        maxLength: 200,
        description: 'Part of an audited address, such as "acme" or "acme.com/shop", or "latest". Leave empty for the most recent audit.',
      },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, untrustedContentHint: true },
});

const TOP_ISSUE_COUNT = 5;
const CANDIDATE_COUNT = 5;
const TITLE_MAX = 120;

interface GetAuditSummaryArgs {
  audit?: string;
}

interface ViolationRow {
  title: string | null;
  severity: string | null;
  wcag_guideline: string | null;
}

/** `https://www.Acme.com/shop/` → `acme.com/shop`. */
function normalizeAddress(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

/** Removes HTML tags and collapses whitespace so third-party markup never reaches the agent. */
function plainText(value: string): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type Resolution = { kind: 'run'; run: AuditRun } | { kind: 'ambiguous'; runs: AuditRun[] };

/** Picks the run the phrase refers to. Runs are newest first. */
function resolveRun(runs: readonly AuditRun[], phrase: string | undefined): Resolution {
  const query = normalizeAddress(phrase ?? '');
  if (!query || query === 'latest') return { kind: 'run', run: runs[0] };

  const matches = runs.filter((run) => normalizeAddress(run.url).includes(query));
  if (matches.length === 0) {
    const addresses = [...new Set(runs.map((run) => run.url))].slice(0, CANDIDATE_COUNT).map((url) => truncate(url, 200));
    throw toolError(
      `No audited address matches "${truncate(phrase ?? '', 60)}". Audited addresses include: ${addresses.join(', ')}.`
    );
  }

  const exact = matches.find((run) => normalizeAddress(run.url) === query);
  if (exact) return { kind: 'run', run: exact };

  // Newest run for each distinct address, in newest-first order.
  const byAddress = new Map<string, AuditRun>();
  for (const run of matches) {
    const key = normalizeAddress(run.url);
    if (!byAddress.has(key)) byAddress.set(key, run);
  }
  if (byAddress.size === 1) return { kind: 'run', run: matches[0] };
  return { kind: 'ambiguous', runs: [...byAddress.values()] };
}

async function fetchViolations(auditId: string, signal: AbortSignal): Promise<ViolationRow[]> {
  const { data, error } = await supabase
    .from('violations')
    .select('title, severity, wcag_guideline')
    .eq('audit_id', auditId)
    .abortSignal(signal);
  if (error) throw toolError('The issues for this audit could not be loaded right now. Try again in a moment.');
  return (data ?? []) as ViolationRow[];
}

function severityRank(severity: string | null): number {
  const index = SEVERITIES.indexOf(severity as Severity);
  return index === -1 ? SEVERITIES.length : index;
}

function summarize(run: AuditRun, violations: readonly ViolationRow[]) {
  const issueCounts = Object.fromEntries(SEVERITIES.map((severity) => [severity, 0])) as Record<Severity, number>;
  for (const violation of violations) {
    if (SEVERITIES.includes(violation.severity as Severity)) issueCounts[violation.severity as Severity] += 1;
  }
  const topIssues = violations
    .map((violation, index) => ({ violation, index }))
    .sort((a, b) => severityRank(a.violation.severity) - severityRank(b.violation.severity) || a.index - b.index)
    .slice(0, TOP_ISSUE_COUNT)
    .map(({ violation }) => ({
      severity: violation.severity ?? 'unknown',
      title: truncate(plainText(violation.title ?? 'Untitled issue'), TITLE_MAX),
      wcag: violation.wcag_guideline ? truncate(plainText(violation.wcag_guideline), 20) : null,
    }));
  const { primary } = run;
  return {
    status: 'ok' as const,
    url: truncate(run.url, 200),
    audited_at: dateOnly(run.createdAt),
    device: primary.device_type,
    scores: {
      accessibility: primary.accessibility_score,
      performance: primary.performance_score,
      best_practices: primary.best_practices_score,
      seo: primary.seo_score,
    },
    issue_counts: issueCounts,
    total_issues: violations.length,
    top_issues: topIssues,
  };
}

/** Registers `get_audit_summary` for any session, including anonymous ones (RLS scopes the rows). */
export function useGetAuditSummaryTool(): void {
  const { user } = useAuth();
  const userIdRef = useRef<string | null>(user?.id ?? null);
  userIdRef.current = user?.id ?? null;

  useWebMCP<GetAuditSummaryArgs, object>({
    ...getAuditSummaryTool,
    enabled: !!user,
    execute: async ({ audit }, { signal }) => {
      const noAudits = "You haven't run any audits yet. Offer to open the audit page with initiate_web_audit.";
      const userId = userIdRef.current;
      if (!userId) throw toolError(noAudits);
      const runs = groupRuns(await fetchAuditRows(userId, signal));
      if (runs.length === 0) throw toolError(noAudits);

      const resolution = resolveRun(runs, audit);
      if (resolution.kind === 'ambiguous') {
        return capOutput({
          status: 'ambiguous',
          message: `More than one audited address matches "${truncate(audit ?? '', 60)}". Ask which one.`,
          candidates: resolution.runs.slice(0, CANDIDATE_COUNT).map((run) => ({
            url: truncate(run.url, 200),
            audited_at: dateOnly(run.createdAt),
          })),
        });
      }

      const violations = await fetchViolations(resolution.run.primary.id, signal);
      return capOutput(summarize(resolution.run, violations));
    },
  });
}
