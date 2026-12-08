import { useAuditTools } from './tools/audit';
import { useComplianceTools } from './tools/compliance';
import { useMonitorActionTools } from './tools/monitorActions';
import { useMonitorReadTools } from './tools/monitorRead';
import { useNavigationTools } from './tools/navigation';
import { useResourceTools } from './tools/resources';
import { useModelContextSupported } from './useModelContextSupported';

/** Calls every lane's tool hook. Only mounted when WebMCP is available. */
function WebMCPToolRegistrar() {
  useNavigationTools();
  useAuditTools();
  useResourceTools();
  useMonitorReadTools();
  useMonitorActionTools();
  useComplianceTools();
  return null;
}

/**
 * Registers Univia's WebMCP tools for in-browser AI agents. Renders nothing,
 * and does nothing in browsers without `document.modelContext`.
 * Mount once, inside the router and auth providers.
 */
export function WebMCPTools() {
  const supported = useModelContextSupported();
  return supported ? <WebMCPToolRegistrar /> : null;
}

export default WebMCPTools;
