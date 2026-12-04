import { useWebMCP } from 'use-webmcp-tool';
import { filterProfessionalResources, loadProfessionalResources } from '../../../hooks/useProfessionalResources';
import type { ProfessionalResource } from '../../../types';
import { defineTool } from '../../lib/budgets';
import { toolError } from '../../lib/errors';
import { capOutput, paginate, truncate } from '../../lib/toolOutput';

export const PROFESSIONAL_TYPES = ['lawyer', 'developer', 'consultant', 'auditor'] as const satisfies readonly ProfessionalResource['type'][];

export const PROFESSIONALS_PAGE_SIZE = 5;

const LOAD_ERROR = 'The professional directory could not be loaded. Try again in a moment.';

const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    query: { type: 'string', description: 'Topic, specialization, or name to match, e.g. "ADA Title III" or "React" (optional)' },
    type: { type: 'string', enum: PROFESSIONAL_TYPES, description: 'Kind of professional (optional)' },
    location: { type: 'string', description: 'City or two-letter state code, e.g. "Austin" or "CA" (optional)' },
    page: { type: 'integer', minimum: 1, description: 'Page of results, starting at 1 (optional)' },
  },
  additionalProperties: false,
} as const;

export const findProfessionalsTool = defineTool({
  name: 'find_professionals',
  description:
    "Searches Univia's vetted directory of accessibility lawyers, developers, consultants, and auditors. Returns each listing's name, type, location, specializations, website, and whether it is pro bono or verified, verified first. Use when the user wants to hire or find help; use get_situation_guidance first if they are unsure which kind of professional they need. Never contacts anyone.",
  inputSchema: INPUT_SCHEMA,
  annotations: { readOnlyHint: true, untrustedContentHint: true },
});

export interface FindProfessionalsArgs {
  query?: string;
  type?: ProfessionalResource['type'];
  location?: string;
  page?: number;
}

export interface ProfessionalSummary {
  name: string;
  type: ProfessionalResource['type'];
  location: string | null;
  specializations: string[];
  website: string | null;
  pro_bono: boolean;
  verified: boolean;
}

let directory: Promise<ProfessionalResource[]> | null = null;

/** Loads the directory once per page session; a failed load is not cached. */
function loadDirectory(): Promise<ProfessionalResource[]> {
  if (!directory) {
    directory = loadProfessionalResources().catch((error: unknown) => {
      directory = null;
      throw error;
    });
  }
  return directory;
}

/** Clears the cached directory (tests, or after listings change). */
export function resetProfessionalDirectoryCache(): void {
  directory = null;
}

/** Third-party text as plain, single-line, bounded text. */
function plain(text: string | undefined, max: number): string {
  return truncate((text ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), max);
}

function safeWebsite(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? truncate(parsed.href, 200) : null;
  } catch {
    return null;
  }
}

function summarize(resource: ProfessionalResource): ProfessionalSummary {
  const { location: place = '', state = '' } = resource;
  const location = plain(state && !place.includes(state) ? [place, state].filter(Boolean).join(', ') : place, 80);
  return {
    name: plain(resource.name, 80),
    type: resource.type,
    location: location || null,
    specializations: (resource.specializations ?? []).slice(0, 5).map((s) => plain(s, 40)).filter(Boolean),
    website: safeWebsite(resource.website),
    pro_bono: Boolean(resource.pro_bono),
    verified: Boolean(resource.verified),
  };
}

function matchesLocation(resource: ProfessionalResource, location: string): boolean {
  const needle = location.trim().toLowerCase();
  if (!needle) return true;
  return [resource.location, resource.state].some((field) => field?.toLowerCase().includes(needle));
}

/** Filters the cached directory and returns one page of plain-text summaries. */
export async function findProfessionals({ query = '', type, location = '', page = 1 }: FindProfessionalsArgs, signal?: AbortSignal) {
  if (type && !(PROFESSIONAL_TYPES as readonly string[]).includes(type)) {
    throw toolError(`Unknown type "${String(type)}". Use one of: ${PROFESSIONAL_TYPES.join(', ')}.`);
  }

  let resources: ProfessionalResource[];
  try {
    resources = await loadDirectory();
  } catch {
    throw toolError(LOAD_ERROR);
  }
  if (signal?.aborted) throw toolError('The request was cancelled.');

  const matches = filterProfessionalResources(resources, query, type ?? 'all').filter((r) => matchesLocation(r, location));
  const result = paginate(matches.map(summarize), page, PROFESSIONALS_PAGE_SIZE);

  let note: string | undefined;
  if (resources.length === 0) {
    note = 'Vetted listings are still in review, so the directory is empty. Use get_situation_guidance for free and low-cost help.';
  } else if (matches.length === 0) {
    note = 'No listings match. Try fewer filters, a broader query, or a state code for location.';
  } else if (result.items.length === 0) {
    note = `Page ${result.page} is past the end. The last page is ${Math.ceil(matches.length / PROFESSIONALS_PAGE_SIZE)}.`;
  }

  return capOutput(note ? { ...result, note } : result);
}

/** Registers `find_professionals` on every route; the directory is public. */
export function useFindProfessionalsTool(): void {
  useWebMCP<FindProfessionalsArgs>({
    ...findProfessionalsTool,
    execute: (args, { signal }) => findProfessionals(args ?? {}, signal),
  });
}
