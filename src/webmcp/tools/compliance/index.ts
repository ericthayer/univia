import { useGetChecklistProgressTool } from './getChecklistProgress';
import { useInitiateLetterAnalysisTool } from './initiateLetterAnalysis';

/**
 * Compliance WebMCP tools (Lane F). See docs/specs/webmcp/SPEC.md and
 * docs/specs/webmcp/goals/compliance.md.
 */
export function useComplianceTools(): void {
  useGetChecklistProgressTool();
  useInitiateLetterAnalysisTool();
}
