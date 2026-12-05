import { useMonitorNavAccess } from '../../../hooks/useMonitorNavAccess';
import { useGetSiteStatusTool } from './getSiteStatus';
import { useListMonitoredSitesTool } from './listMonitoredSites';

/**
 * Monitor read WebMCP tools (Lane D). See docs/specs/webmcp/SPEC.md and
 * docs/specs/webmcp/goals/monitor-read.md. Registered only while the user
 * has Monitor access, the same gate as the Monitor navigation item.
 */
export function useMonitorReadTools(): void {
  const enabled = useMonitorNavAccess();
  useListMonitoredSitesTool(enabled);
  useGetSiteStatusTool(enabled);
}
