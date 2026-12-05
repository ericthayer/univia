/**
 * Error reporting facade. The Sentry SDK is only fetched after the page has
 * loaded and the main thread is idle, so it never competes with first paint.
 * Errors raised before then are queued (capped) and sent once the SDK is up.
 *
 * Nothing in here imports @sentry/*: that stays in the lazily loaded
 * sentryClient chunk. See docs/specs/error-reporting/SPEC.md.
 */

export interface ReportContext {
  /** Low-cardinality labels, e.g. { area: 'letters' }. */
  tags?: Record<string, string>;
  /** Extra non-PII detail. Scrubbed again before sending. */
  extra?: Record<string, unknown>;
  /** React component stack from an error boundary. */
  componentStack?: string;
}

export interface ErrorReportingConfig {
  enabled: boolean;
  dsn: string;
  environment: string;
  release?: string;
}

export interface Reporter {
  captureException: (error: unknown, context?: ReportContext) => void;
  setUser: (userId: string | null) => void;
}

export interface ReporterModule {
  startSentry: (config: ErrorReportingConfig) => Reporter;
}

interface QueuedError {
  error: unknown;
  context?: ReportContext;
}

const MAX_QUEUED = 20;

let reporter: Reporter | null = null;
let enabled = false;
let queue: QueuedError[] = [];
let pendingUserId: string | null | undefined;
let removeEarlyListeners: (() => void) | null = null;

export function readErrorReportingConfig(env: ImportMetaEnv = import.meta.env): ErrorReportingConfig {
  const dsn = env.VITE_SENTRY_DSN?.trim() ?? '';
  const environment = env.VITE_DEPLOY_CONTEXT?.trim() || (env.PROD ? 'production' : 'development');
  return {
    // Local dev and tests never report; Netlify builds do once the DSN is set.
    enabled: Boolean(dsn) && Boolean(env.PROD),
    dsn,
    environment,
    release: env.VITE_APP_VERSION ? `univia@${env.VITE_APP_VERSION.replace(/^v/, '')}` : undefined,
  };
}

function enqueue(error: unknown, context?: ReportContext): void {
  if (queue.length < MAX_QUEUED) queue.push({ error, context });
}

function installEarlyListeners(): () => void {
  const onError = (event: ErrorEvent): void => {
    enqueue(event.error ?? new Error(event.message || 'Unknown script error'));
  };
  const onRejection = (event: PromiseRejectionEvent): void => {
    enqueue(event.reason, { tags: { mechanism: 'unhandledrejection' } });
  };
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}

function whenIdle(callback: () => void): void {
  const schedule = (): void => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(callback, { timeout: 3000 });
    } else {
      window.setTimeout(callback, 1);
    }
  };
  if (document.readyState === 'complete') {
    schedule();
  } else {
    window.addEventListener('load', schedule, { once: true });
  }
}

/**
 * Starts error reporting. Safe to call once at boot; a no-op when the DSN is
 * missing or the build is not a production build.
 */
export function initErrorReporting(
  config: ErrorReportingConfig = readErrorReportingConfig(),
  loadReporter: () => Promise<ReporterModule> = () => import('./sentryClient'),
): void {
  if (!config.enabled || enabled) return;
  enabled = true;
  removeEarlyListeners = installEarlyListeners();

  whenIdle(() => {
    loadReporter()
      .then(({ startSentry }) => {
        reporter = startSentry(config);
        removeEarlyListeners?.();
        removeEarlyListeners = null;
        if (pendingUserId !== undefined) reporter.setUser(pendingUserId);
        const queued = queue;
        queue = [];
        queued.forEach(({ error, context }) => reporter?.captureException(error, context));
      })
      .catch(() => {
        // Reporting must never break the app (ad blockers often block the chunk or ingest host).
        removeEarlyListeners?.();
        removeEarlyListeners = null;
        enabled = false;
        queue = [];
      });
  });
}

/** Reports a handled error. Queued until the SDK loads; dropped when reporting is off. */
export function reportError(error: unknown, context?: ReportContext): void {
  if (reporter) {
    reporter.captureException(error, context);
  } else if (enabled) {
    enqueue(error, context);
  }
}

/** Associates later reports with a Supabase user id (never email or name). */
export function setReportingUser(userId: string | null): void {
  if (reporter) {
    reporter.setUser(userId);
  } else {
    pendingUserId = userId;
  }
}

/** Test-only reset of module state. */
export function resetErrorReportingForTests(): void {
  removeEarlyListeners?.();
  removeEarlyListeners = null;
  reporter = null;
  enabled = false;
  queue = [];
  pendingUserId = undefined;
}
