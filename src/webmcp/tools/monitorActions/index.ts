import { useMonitorNavAccess } from '../../../hooks/useMonitorNavAccess';
import { useRecheckPageTool } from './recheckPage';
import { useRequestSiteScanTool } from './requestSiteScan';
import { useUpdateIssueStatusTool } from './updateIssueStatus';

/**
 * Monitor action WebMCP tools (Lane E). See docs/specs/webmcp/SPEC.md and
 * docs/specs/webmcp/goals/monitor-actions.md. Registered only while the user
 * has Monitor access.
 */
export function useMonitorActionTools(): void {
  const enabled = useMonitorNavAccess();
  useRequestSiteScanTool(enabled);
  useRecheckPageTool(enabled);
  useUpdateIssueStatusTool(enabled);
}
