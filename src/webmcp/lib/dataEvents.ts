import { useEffect, useRef } from 'react';

/**
 * A tiny in-page event bus so a tool that changes data can make the open page
 * refetch, and wait until it has.
 *
 * Tool side:   `emitDataChanged('monitor-site', siteName)` then
 *              `await waitForRefresh('monitor-site')`.
 * Page side:   `useDataChanged('monitor-site', async () => { await reload(); })`.
 *
 * Each `useDataChanged` handler acknowledges after it settles; `waitForRefresh`
 * resolves on the first acknowledgement or after `timeoutMs` (the page may not
 * be open, which is fine).
 */
export type DataScope = 'monitor-sites' | 'monitor-site' | 'audits' | 'checklist';

export interface DataChangedDetail {
  scope: DataScope;
  /** Optional key, e.g. a site name. Handlers may ignore it. */
  id?: string;
}

const CHANGED = 'univia:webmcp:data-changed';
const REFRESHED = 'univia:webmcp:data-refreshed';

const bus = new EventTarget();

/** Tells any open page showing `scope` to refetch. */
export function emitDataChanged(scope: DataScope, id?: string): void {
  bus.dispatchEvent(new CustomEvent<DataChangedDetail>(CHANGED, { detail: { scope, id } }));
}

/**
 * Resolves `true` when a page acknowledges a refresh of `scope`, or `false`
 * after `timeoutMs`. Call it right after {@link emitDataChanged}; to avoid
 * missing a synchronous acknowledgement, prefer {@link changeAndWait}.
 */
export function waitForRefresh(scope: DataScope, timeoutMs = 3000, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (refreshed: boolean) => {
      clearTimeout(timer);
      bus.removeEventListener(REFRESHED, onRefreshed);
      signal?.removeEventListener('abort', onAbort);
      resolve(refreshed);
    };
    const onRefreshed = (event: Event) => {
      if ((event as CustomEvent<DataChangedDetail>).detail.scope === scope) finish(true);
    };
    const onAbort = () => finish(false);
    const timer = setTimeout(() => finish(false), timeoutMs);
    bus.addEventListener(REFRESHED, onRefreshed);
    signal?.addEventListener('abort', onAbort);
  });
}

/** Emits a change for `scope` and waits for the open page to refresh (or time out). */
export function changeAndWait(scope: DataScope, id?: string, timeoutMs = 3000, signal?: AbortSignal): Promise<boolean> {
  const waiting = waitForRefresh(scope, timeoutMs, signal);
  emitDataChanged(scope, id);
  return waiting;
}

/**
 * Runs `handler` when a tool changes `scope`, then acknowledges so the tool can
 * resolve. Handler failures still acknowledge; the page shows its own error.
 * The latest `handler` is always used, so it may close over current state.
 */
export function useDataChanged(scope: DataScope, handler: (detail: DataChangedDetail) => void | Promise<void>): void {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    const onChanged = (event: Event) => {
      const { detail } = event as CustomEvent<DataChangedDetail>;
      if (detail.scope !== scope) return;
      void Promise.resolve()
        .then(() => handlerRef.current(detail))
        .catch(() => undefined)
        .then(() => {
          bus.dispatchEvent(new CustomEvent<DataChangedDetail>(REFRESHED, { detail }));
        });
    };
    bus.addEventListener(CHANGED, onChanged);
    return () => bus.removeEventListener(CHANGED, onChanged);
  }, [scope]);
}
