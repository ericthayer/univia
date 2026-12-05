/**
 * Lazily loaded Sentry setup. Only errorReporting.ts imports this file, via
 * dynamic import(), so @sentry/react ships in its own chunk.
 */
import {
  browserTracingIntegration,
  captureException,
  consoleLoggingIntegration,
  init,
  setUser,
  withScope,
  type BrowserOptions,
} from '@sentry/react';
import {
  scrubBreadcrumb,
  scrubEvent,
  scrubLog,
  scrubSpan,
  STRICT_DATA_COLLECTION,
  type ScrubbableBreadcrumb,
  type ScrubbableEvent,
  type ScrubbableLog,
  type ScrubbableSpan,
} from '../../../supabase/functions/_shared/pii-scrub.ts';
import type { ErrorReportingConfig, ReportContext, Reporter } from './errorReporting';
import { routeName } from './routeName';

// The scrubbers are typed structurally so the same file serves Deno and Vite;
// these adapters bridge them to the SDK's own event types.
function scrub<T>(value: T, scrubber: (input: ScrubbableEvent) => ScrubbableEvent): T {
  return scrubber(value as unknown as ScrubbableEvent) as unknown as T;
}

export function buildSentryOptions(config: ErrorReportingConfig): BrowserOptions {
  return {
    dsn: config.dsn,
    environment: config.environment,
    release: config.release,
    dataCollection: STRICT_DATA_COLLECTION,
    tracesSampleRate: config.environment === 'production' ? 0.2 : 1,
    // Keep trace headers off Supabase and Edge Function calls: their CORS
    // allow-lists don't include sentry-trace/baggage and preflights would fail.
    tracePropagationTargets: [],
    integrations: [
      browserTracingIntegration({
        beforeStartSpan: (options) => ({ ...options, name: routeName(window.location.pathname) }),
      }),
      consoleLoggingIntegration({ levels: ['warn', 'error'] }),
    ],
    ignoreErrors: [
      'ResizeObserver loop limit exceeded',
      'ResizeObserver loop completed with undelivered notifications',
    ],
    denyUrls: [/^(?:chrome|moz|safari(?:-web)?)-extension:\/\//i],
    beforeSend: (event) => scrub(event, scrubEvent),
    beforeSendSpan: (span) => scrubSpan(span as unknown as ScrubbableSpan) as unknown as typeof span,
    beforeBreadcrumb: (breadcrumb) =>
      scrubBreadcrumb(breadcrumb as unknown as ScrubbableBreadcrumb) as unknown as typeof breadcrumb,
    beforeSendLog: (log) => scrubLog(log as unknown as ScrubbableLog) as unknown as typeof log,
  };
}

export function startSentry(config: ErrorReportingConfig): Reporter {
  init(buildSentryOptions(config));

  return {
    captureException: (error: unknown, context?: ReportContext) => {
      withScope((scope) => {
        if (context?.tags) scope.setTags(context.tags);
        if (context?.extra) scope.setExtras(context.extra);
        if (context?.componentStack) scope.setContext('react', { componentStack: context.componentStack });
        captureException(error);
      });
    },
    setUser: (userId: string | null) => setUser(userId ? { id: userId } : null),
  };
}
