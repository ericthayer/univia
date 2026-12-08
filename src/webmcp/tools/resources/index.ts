import { useFindProfessionalsTool } from './findProfessionals';
import { useGetSituationGuidanceTool } from './getSituationGuidance';

/**
 * Resource WebMCP tools (Lane C). See docs/specs/webmcp/SPEC.md and
 * docs/specs/webmcp/goals/resources.md. Both tools are public and read-only.
 */
export function useResourceTools(): void {
  useFindProfessionalsTool();
  useGetSituationGuidanceTool();
}
