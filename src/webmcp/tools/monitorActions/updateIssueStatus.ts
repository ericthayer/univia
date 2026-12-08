import { useWebMCP } from "use-webmcp-tool";
import {
  markIssueFixed,
  undoMarkFixed,
  type MonitorIssue,
  type SiteDetail,
} from "../../../services/monitor.service";
import { defineTool } from "../../lib/budgets";
import {
  fromMonitorResult,
  toolError,
  toolErrorMessage,
} from "../../lib/errors";
import { capOutput } from "../../lib/toolOutput";
import { loadSiteForAction, refreshMonitorUi, shortId } from "./shared";

export const MAX_NOTE_LENGTH = 500;
const MAX_LISTED_ISSUES = 10;

const INPUT_SCHEMA = {
  type: "object",
  properties: {
    site: {
      type: "string",
      description: 'Site name or address, for example "Acme" or "acme.com"',
    },
    issue: {
      type: "string",
      description:
        'Issue short ID from get_site_status, or a rule ID such as "color-contrast" if only one issue has it',
    },
    status: {
      type: "string",
      enum: ["fixed", "open"],
      description:
        '"fixed" marks an open issue as fixed; "open" undoes an earlier mark',
    },
    note: {
      type: "string",
      maxLength: MAX_NOTE_LENGTH,
      description: "Optional note on what was fixed",
    },
  },
  required: ["site", "issue", "status"],
  additionalProperties: false,
} as const;

export const updateIssueStatusTool = defineTool({
  name: "update_issue_status",
  description:
    'Marks a monitored accessibility issue as fixed after the user fixed it, or undoes that mark with status "open". The next scan confirms or reopens the fix. Identify the issue by its short ID from get_site_status. Only open issues can be marked fixed, and only marked-fixed issues can be reopened.',
  inputSchema: INPUT_SCHEMA,
});

export interface UpdateIssueStatusArgs {
  site: string;
  issue: string;
  status: "fixed" | "open";
  note?: string;
}

function pageUrl(detail: SiteDetail, issue: MonitorIssue): string {
  return (
    detail.pages.find((page) => page.id === issue.page_id)?.url ??
    "unknown page"
  );
}

function describeIssues(
  detail: SiteDetail,
  issues: readonly MonitorIssue[],
): string {
  const shown = issues
    .slice(0, MAX_LISTED_ISSUES)
    .map((issue) => `${shortId(issue.id)} (${pageUrl(detail, issue)})`);
  const more =
    issues.length > shown.length
      ? ` and ${issues.length - shown.length} more`
      : "";
  return `${shown.join(", ")}${more}`;
}

/** Short-ID (or full UUID) prefix first, then a rule ID that only one issue has. */
export function matchIssue(
  detail: SiteDetail,
  siteName: string,
  query: string,
): MonitorIssue {
  const needle = query.trim().toLowerCase();
  if (!needle) throw toolError("Give the issue short ID from get_site_status.");

  const byId = detail.issues.filter((issue) =>
    issue.id.toLowerCase().startsWith(needle),
  );
  if (byId.length === 1) return byId[0];
  if (byId.length > 1) {
    throw toolError(
      `"${query}" matches several issues on ${siteName}: ${describeIssues(detail, byId)}. Use a longer ID.`,
    );
  }

  const byRule = detail.issues.filter(
    (issue) => issue.rule_id.toLowerCase() === needle,
  );
  if (byRule.length === 1) return byRule[0];
  if (byRule.length > 1) {
    throw toolError(
      `Rule "${query}" has ${byRule.length} issues on ${siteName}: ${describeIssues(detail, byRule)}. Call again with one short ID.`,
    );
  }

  throw toolError(
    `No issue "${query}" on ${siteName}. It may be stale or belong to another site; call get_site_status for current short IDs.`,
  );
}

/** Marks an issue fixed, or undoes the mark. */
export async function updateIssueStatus(
  { site: query, issue: issueQuery, status, note }: UpdateIssueStatusArgs,
  signal?: AbortSignal,
) {
  try {
    if (status !== "fixed" && status !== "open")
      throw toolError('status must be "fixed" or "open".');
    const trimmedNote = note?.trim() ?? "";
    if (trimmedNote.length > MAX_NOTE_LENGTH) {
      throw toolError(
        `The note is too long. Keep it to ${MAX_NOTE_LENGTH} characters.`,
      );
    }

    const loaded = await loadSiteForAction(query);
    if (loaded.choice) return loaded.choice;
    const { site, detail } = loaded;

    const issue = matchIssue(detail, site.name, issueQuery);
    const id = shortId(issue.id);
    if (status === "fixed" && issue.state !== "open") {
      throw toolError(
        issue.state === "marked_fixed"
          ? `Issue ${id} is already marked fixed. The next scan confirms it.`
          : `Issue ${id} is already resolved; only open issues can be marked fixed.`,
      );
    }
    if (status === "open" && issue.state !== "marked_fixed") {
      throw toolError(
        `Issue ${id} is not marked fixed (it is ${issue.state.replace("_", " ")}), so there is nothing to undo.`,
      );
    }
    if (signal?.aborted) throw toolError("The request was cancelled.");

    if (status === "fixed")
      fromMonitorResult(await markIssueFixed(issue.id, trimmedNote));
    else fromMonitorResult(await undoMarkFixed(issue.id));

    const ui_refreshed = await refreshMonitorUi(site, signal);
    return capOutput({
      status: status === "fixed" ? "marked_fixed" : "open",
      site: site.name,
      issue: { id, rule: issue.rule_id, page_url: pageUrl(detail, issue) },
      ui_refreshed,
      note:
        status === "fixed"
          ? "The next scan confirms the fix."
          : "The issue is open again.",
    });
  } catch (error) {
    throw toolError(toolErrorMessage(error));
  }
}

/** Registers `update_issue_status` while `enabled` (the user has Monitor access). */
export function useUpdateIssueStatusTool(enabled: boolean): void {
  useWebMCP<UpdateIssueStatusArgs>({
    ...updateIssueStatusTool,
    execute: (args, { signal }) => updateIssueStatus(args, signal),
    enabled,
  });
}
