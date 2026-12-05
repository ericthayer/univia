import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  initErrorReporting,
  LOAD_DELAY_MS,
  readErrorReportingConfig,
  reportError,
  resetErrorReportingForTests,
  setReportingUser,
  type ErrorReportingConfig,
  type Reporter,
} from './errorReporting';

const enabledConfig: ErrorReportingConfig = {
  enabled: true,
  dsn: 'https://key@example.ingest.sentry.io/1',
  environment: 'production',
  release: 'univia@1.2.3',
};

function fakeReporter(): Reporter & { captureException: ReturnType<typeof vi.fn>; setUser: ReturnType<typeof vi.fn> } {
  return { captureException: vi.fn(), setUser: vi.fn() };
}

async function flushIdle(): Promise<void> {
  await vi.runAllTimersAsync();
}

describe('readErrorReportingConfig', () => {
  it('stays off without a DSN or outside production builds', () => {
    expect(readErrorReportingConfig({ PROD: true } as ImportMetaEnv).enabled).toBe(false);
    expect(
      readErrorReportingConfig({ PROD: false, VITE_SENTRY_DSN: 'https://k@x/1' } as unknown as ImportMetaEnv).enabled,
    ).toBe(false);
  });

  it('builds release and environment from build-time values', () => {
    const config = readErrorReportingConfig({
      PROD: true,
      VITE_SENTRY_DSN: ' https://k@x/1 ',
      VITE_DEPLOY_CONTEXT: 'deploy-preview',
      VITE_APP_VERSION: 'v1.4.0',
    } as unknown as ImportMetaEnv);
    expect(config).toEqual({
      enabled: true,
      dsn: 'https://k@x/1',
      environment: 'deploy-preview',
      release: 'univia@1.4.0',
    });
  });
});

describe('initErrorReporting', () => {
  afterEach(() => {
    resetErrorReportingForTests();
    vi.useRealTimers();
  });

  it('does not load the SDK when disabled and drops reports', async () => {
    vi.useFakeTimers();
    const load = vi.fn();
    initErrorReporting({ ...enabledConfig, enabled: false }, load);
    reportError(new Error('ignored'));
    await flushIdle();
    expect(load).not.toHaveBeenCalled();
  });

  it('queues errors and the user until the SDK loads, then sends them', async () => {
    vi.useFakeTimers();
    const reporter = fakeReporter();
    const startSentry = vi.fn(() => reporter);
    initErrorReporting(enabledConfig, async () => ({ startSentry }));

    const early = new Error('early');
    reportError(early, { tags: { area: 'test' } });
    setReportingUser('user-1');
    expect(startSentry).not.toHaveBeenCalled();

    await flushIdle();

    expect(startSentry).toHaveBeenCalledWith(enabledConfig);
    expect(reporter.setUser).toHaveBeenCalledWith('user-1');
    expect(reporter.captureException).toHaveBeenCalledWith(early, { tags: { area: 'test' } });

    const later = new Error('later');
    reportError(later);
    expect(reporter.captureException).toHaveBeenLastCalledWith(later, undefined);
  });

  it('captures uncaught errors raised before the SDK loads', async () => {
    vi.useFakeTimers();
    const reporter = fakeReporter();
    initErrorReporting(enabledConfig, async () => ({ startSentry: () => reporter }));

    const boom = new Error('boom');
    window.dispatchEvent(new ErrorEvent('error', { error: boom, message: 'boom' }));
    await flushIdle();

    expect(reporter.captureException).toHaveBeenCalledWith(boom, undefined);
  });

  it('waits for the post-load delay when nothing has gone wrong', async () => {
    vi.useFakeTimers();
    const startSentry = vi.fn(fakeReporter);
    initErrorReporting(enabledConfig, async () => ({ startSentry }));

    await vi.advanceTimersByTimeAsync(LOAD_DELAY_MS - 100);
    expect(startSentry).not.toHaveBeenCalled();

    await flushIdle();
    expect(startSentry).toHaveBeenCalledTimes(1);
  });

  it('loads early, once, as soon as an error is queued', async () => {
    vi.useFakeTimers();
    const startSentry = vi.fn(fakeReporter);
    initErrorReporting(enabledConfig, async () => ({ startSentry }));

    reportError(new Error('first'));
    reportError(new Error('second'));
    await vi.advanceTimersByTimeAsync(100);
    expect(startSentry).toHaveBeenCalledTimes(1);

    await flushIdle();
    expect(startSentry).toHaveBeenCalledTimes(1);
  });

  it('turns itself off quietly when the SDK chunk fails to load', async () => {
    vi.useFakeTimers();
    initErrorReporting(enabledConfig, () => Promise.reject(new Error('blocked')));
    await flushIdle();
    expect(() => reportError(new Error('after failure'))).not.toThrow();
  });
});
