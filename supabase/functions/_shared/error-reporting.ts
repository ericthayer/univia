/**
 * Sentry error reporting for Edge Functions (Sentry project: univia-edge).
 *
 * - Off unless the SENTRY_DSN function secret is set.
 * - Default integrations are disabled: the Deno SDK has no per-request scope
 *   isolation under Deno.serve, so all request context is passed through
 *   withScope (see Supabase "Monitoring with Sentry").
 * - Every payload goes through the shared PII scrubber; request bodies,
 *   headers and letter text are never attached.
 */
import * as Sentry from 'npm:@sentry/deno@11.23.0';
import {
  scrubEvent,
  scrubLog,
  STRICT_DATA_COLLECTION,
  type ScrubbableEvent,
  type ScrubbableLog,
} from './pii-scrub.ts';

type Handler = (req: Request) => Response | Promise<Response>;

interface EdgeReportContext {
  requestId?: string;
  tags?: Record<string, string>;
  /**
   * Send only the error type and stack frames. Use where the message could echo
   * user content (e.g. JSON parse errors quoting model output about a letter).
   */
  withholdMessage?: boolean;
}

/** Keeps the error's type and stack frames, drops its message. */
export function withoutMessage(error: unknown): Error {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const safe = new Error('[message withheld]');
  safe.name = name;
  const frames = error instanceof Error && error.stack
    ? error.stack.split('\n').filter((line) => /^\s+at\s/.test(line))
    : [];
  safe.stack = [`${name}: [message withheld]`, ...frames].join('\n');
  return safe;
}

declare const EdgeRuntime: { waitUntil?: (promise: Promise<unknown>) => void } | undefined;

let initialized: boolean | null = null;
// Request ids already reported explicitly, so the 5xx catch-all doesn't double-report.
const reportedRequestIds = new Set<string>();

function ensureInit(): boolean {
  if (initialized !== null) return initialized;
  const dsn = Deno.env.get('SENTRY_DSN')?.trim();
  if (!dsn) {
    initialized = false;
    return false;
  }

  try {
    Sentry.init({
      dsn,
      defaultIntegrations: false,
      dataCollection: STRICT_DATA_COLLECTION,
      // Client reports start an interval and call Deno.unrefTimer on it, which throws
      // "expected f64" in the Supabase Edge Runtime (1.79, Deno 2.1 compat).
      sendClientReports: false,
      environment: Deno.env.get('SENTRY_ENVIRONMENT')?.trim() || 'production',
      integrations: [Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] })],
      beforeSend: (event) => scrubEvent(event as unknown as ScrubbableEvent) as unknown as typeof event,
      beforeSendLog: (log) => scrubLog(log as unknown as ScrubbableLog) as unknown as typeof log,
    });
    const region = Deno.env.get('SB_REGION');
    if (region) Sentry.setTag('region', region);
    initialized = true;
  } catch (error) {
    // Reporting must never take a function down. Stay off for this instance.
    initialized = false;
    console.warn({ event: 'sentry_init_failed', errorType: error instanceof Error ? error.name : 'UnknownError' });
  }
  return initialized;
}

/** Runs a Sentry call; a failure inside the SDK is swallowed so the response is unaffected. */
function safely(action: () => void): void {
  try {
    action();
  } catch {
    // Ignore: losing one report is better than failing the request.
  }
}

/** Sends buffered events and logs after the response, without delaying it. */
function flushInBackground(): void {
  safely(() => {
    const flushing = Sentry.flush(2000).catch(() => false);
    if (typeof EdgeRuntime !== 'undefined' && typeof EdgeRuntime?.waitUntil === 'function') {
      EdgeRuntime.waitUntil(flushing);
    }
  });
}

function rememberReported(requestId: string): void {
  reportedRequestIds.add(requestId);
  if (reportedRequestIds.size > 500) {
    const oldest = reportedRequestIds.values().next().value;
    if (oldest) reportedRequestIds.delete(oldest);
  }
}

/** Reports a handled error with its stack. Use in a function's top-level catch. */
export function reportEdgeError(functionName: string, error: unknown, context: EdgeReportContext = {}): void {
  if (!ensureInit()) return;
  safely(() => Sentry.withScope((scope) => {
    scope.setTag('function', functionName);
    if (context.requestId) scope.setTag('request_id', context.requestId);
    if (context.tags) scope.setTags(context.tags);
    Sentry.captureException(context.withholdMessage ? withoutMessage(error) : error);
    // Only once the capture went through, so a failed capture still gets the 5xx catch-all.
    if (context.requestId) rememberReported(context.requestId);
  }));
}

/**
 * Wraps a Deno.serve handler: reports thrown errors (then rethrows, keeping
 * the runtime's behavior) and any 5xx response not already reported.
 */
export function withErrorReporting(functionName: string, handler: Handler): Handler {
  return async (req: Request): Promise<Response> => {
    const active = ensureInit();
    try {
      const response = await handler(req);
      if (active && response.status >= 500) {
        const requestId = response.headers.get('X-Request-ID') ?? undefined;
        if (!requestId || !reportedRequestIds.delete(requestId)) {
          safely(() => Sentry.withScope((scope) => {
            scope.setTag('function', functionName);
            scope.setTag('status', String(response.status));
            if (requestId) scope.setTag('request_id', requestId);
            scope.setFingerprint([functionName, String(response.status)]);
            Sentry.captureMessage(`${functionName} responded ${response.status}`, 'error');
          }));
        }
      }
      return response;
    } catch (error) {
      if (active) {
        safely(() => Sentry.withScope((scope) => {
          scope.setTag('function', functionName);
          scope.setTag('mechanism', 'unhandled');
          Sentry.captureException(error);
        }));
      }
      throw error;
    } finally {
      if (active) flushInBackground();
    }
  };
}
