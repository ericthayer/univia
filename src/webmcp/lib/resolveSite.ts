import type { MonitorSite } from '../../services/monitor.service';
import { toolError } from './errors';

export type ResolveSiteResult =
  | { site: MonitorSite; candidates?: never }
  | { site?: never; candidates: MonitorSite[] };

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function hostOf(origin: string): string {
  try {
    return new URL(origin).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return normalize(origin);
  }
}

function hostOfQuery(query: string): string | null {
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(query) ? query : `https://${query}`;
  try {
    return new URL(candidate).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function pick(matches: MonitorSite[]): ResolveSiteResult | null {
  if (matches.length === 1) return { site: matches[0] };
  if (matches.length > 1) return { candidates: matches };
  return null;
}

/**
 * Finds the monitored site an agent means by a name, origin or hostname, so
 * agents never handle site IDs. Tries, in order:
 * 1. exact name (case-insensitive);
 * 2. origin or hostname (`https://acme.com`, `acme.com`, `www.acme.com/page`);
 * 3. partial name or hostname.
 *
 * Returns `{ site }` for one match or `{ candidates }` when a step matches
 * several (ask the user to choose). Throws a {@link ToolError} listing the
 * user's site names when nothing matches.
 */
export function resolveSite(query: string, sites: readonly MonitorSite[]): ResolveSiteResult {
  const q = normalize(query);
  if (!q) throw toolError(`Name a site. ${listSites(sites)}`);

  const exact = pick(sites.filter((site) => normalize(site.name) === q));
  if (exact) return exact;

  const host = hostOfQuery(q);
  if (host) {
    const byHost = pick(sites.filter((site) => hostOf(site.origin) === host));
    if (byHost) return byHost;
  }

  const partial = pick(sites.filter((site) => normalize(site.name).includes(q) || hostOf(site.origin).includes(q)));
  if (partial) return partial;

  throw toolError(`No site matches "${query.trim()}". ${listSites(sites)}`);
}

function listSites(sites: readonly MonitorSite[]): string {
  if (sites.length === 0) return 'You do not monitor any sites yet.';
  return `Your sites: ${sites.map((site) => site.name).join(', ')}.`;
}
