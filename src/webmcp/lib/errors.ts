import type { MonitorResult } from '../../services/monitor.service';

/**
 * An error whose message tells the agent what to do next, for example
 * `No site matches "bakery". Your sites: Acme, Shop.` Throw it from `execute`;
 * `use-webmcp-tool` returns it as `{ isError: true }` with the message.
 */
export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolError';
  }
}

/** Creates a {@link ToolError}. Usage: `throw toolError('Sign in to see your audits.')`. */
export function toolError(message: string): ToolError {
  return new ToolError(message);
}

/**
 * Unwraps a Monitor service result. On failure, throws a {@link ToolError}
 * with the service's user-facing message (already mapped by
 * `monitorErrorMessage`), so codes like the daily scan quota read the same as
 * in the UI.
 */
export function fromMonitorResult<T>(result: MonitorResult<T>): T {
  if (result.ok) return result.value;
  throw toolError(result.message);
}

/**
 * A safe message for an unexpected failure. Never exposes stack traces, SQL or
 * raw codes: `ToolError` messages pass through, anything else becomes the
 * generic fallback.
 */
export function toolErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  return error instanceof ToolError ? error.message : fallback;
}
