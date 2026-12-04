import { useGetAuditSummaryTool } from './getAuditSummary';
import { useInitiateWebAuditTool } from './initiateWebAudit';
import { useListMyAuditsTool } from './listMyAudits';

/**
 * Audit WebMCP tools (Lane B). See docs/specs/webmcp/goals/audit.md.
 * Each tool declares its definition with `defineTool` in its own module.
 */
export function useAuditTools(): void {
  useInitiateWebAuditTool();
  useListMyAuditsTool();
  useGetAuditSummaryTool();
}
