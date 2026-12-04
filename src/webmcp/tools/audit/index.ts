import { useInitiateWebAuditTool } from './initiateWebAudit';

/**
 * Audit WebMCP tools (Lane B). See docs/specs/webmcp/goals/audit.md.
 * Each tool declares its definition with `defineTool` in its own module.
 */
export function useAuditTools(): void {
  useInitiateWebAuditTool();
}
