import { matchPath } from 'react-router-dom';
import { ROUTE_PATHS } from '../../config/navigation';
import { scrubUrl } from '../../../supabase/functions/_shared/pii-scrub.ts';

// Routes declared inline in App.tsx rather than in ROUTE_PATHS.
const EXTRA_ROUTE_PATTERNS = [
  '/settings',
  '/pricing',
  '/pattern-library',
  '/admin/users',
  '/admin/billing',
  '/admin/settings',
  '/admin/test-analysis',
];

// Static patterns first so '/audit' wins over '/audit/:id' only when it matches exactly.
const ROUTE_PATTERNS = [...new Set([...Object.values(ROUTE_PATHS), ...EXTRA_ROUTE_PATTERNS])].sort(
  (a, b) => Number(a.includes(':')) - Number(b.includes(':')),
);

/**
 * Turns a pathname into its route pattern (e.g. /audit/123 -> /audit/:id) so
 * traces group by page and never carry ids or tokens. Unknown paths fall back
 * to the generic URL scrubber.
 */
export function routeName(pathname: string): string {
  const match = ROUTE_PATTERNS.find((pattern) => matchPath({ path: pattern, end: true }, pathname));
  return match ?? scrubUrl(pathname);
}
