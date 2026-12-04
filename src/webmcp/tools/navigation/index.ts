import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useWebMCP } from 'use-webmcp-tool';
import { useAuth } from '../../../contexts/AuthContext';
import { useMonitorNavAccess } from '../../../hooks/useMonitorNavAccess';
import { toolError } from '../../lib/errors';
import { accessError, DESTINATIONS, isDestination, type AccessState } from './destinations';
import { describePage, getPageContextTool } from './getPageContext';
import {
  NAVIGATION_TIMEOUT_MS,
  navigateToPageTool,
  type NavigateToPageArgs,
  type NavigateToPageResult,
} from './navigateToPage';
import { searchHelp, searchHelpTool, type SearchHelpArgs } from './searchHelp';

interface PendingNavigation {
  target: string;
  resolve: (pathname: string) => void;
}

/**
 * Navigation WebMCP tools (Lane A): `navigate_to_page`, `get_page_context` and `search_help`.
 * See docs/specs/webmcp/goals/navigation.md.
 */
export function useNavigationTools(): void {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isRegistered } = useAuth();
  const monitorAccess = useMonitorNavAccess();
  const access: AccessState = { hasSession: Boolean(user), isRegistered, monitorAccess };

  // Resolved by the effect below once the router reports the new location.
  const pending = useRef<PendingNavigation | null>(null);

  useEffect(() => {
    const waiter = pending.current;
    if (!waiter) return;
    pending.current = null;
    waiter.resolve(location.pathname);
  }, [location.key, location.pathname]);

  const waitForNavigation = useCallback(
    (target: string, signal: AbortSignal): Promise<string> =>
      new Promise((resolve, reject) => {
        const finish = (callback: () => void) => {
          clearTimeout(timer);
          signal.removeEventListener('abort', onAbort);
          if (pending.current === waiter) pending.current = null;
          callback();
        };
        const onAbort = () => finish(() => reject(toolError('Navigation was cancelled.')));
        const timer = setTimeout(
          () => finish(() => reject(toolError('The page did not change in time. Call get_page_context to see where the user is.'))),
          NAVIGATION_TIMEOUT_MS,
        );
        const waiter: PendingNavigation = { target, resolve: (pathname) => finish(() => resolve(pathname)) };
        signal.addEventListener('abort', onAbort, { once: true });
        pending.current = waiter;
      }),
    [],
  );

  useWebMCP<NavigateToPageArgs, NavigateToPageResult>({
    ...navigateToPageTool,
    async execute({ destination }, { signal }) {
      if (!isDestination(destination)) {
        throw toolError(`Unknown destination "${String(destination)}". Call get_page_context to list the destinations the user can open.`);
      }
      const blocked = accessError(destination, access);
      if (blocked) throw toolError(blocked);

      const { path, title } = DESTINATIONS[destination];
      if (location.pathname === path) return { path, title };
      if (signal.aborted) throw toolError('Navigation was cancelled.');

      const arrived = waitForNavigation(path, signal);
      navigate(path);
      const pathname = await arrived;
      if (pathname !== path) {
        throw toolError(`${title} redirected the user to ${pathname}. Call get_page_context to see what they can do there.`);
      }
      return { path, title };
    },
  });

  useWebMCP({
    ...getPageContextTool,
    execute: () => describePage(location.pathname, access),
  });

  useWebMCP<SearchHelpArgs>({
    ...searchHelpTool,
    execute(args) {
      if (typeof args?.query !== 'string' || args.query.trim().length < 2) {
        throw toolError('Give search_help a query of at least 2 characters, for example "color contrast".');
      }
      return searchHelp(args);
    },
  });
}
