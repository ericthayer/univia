import { COMMON_TOPICS, FEATURED_ARTICLES, HELP_CATEGORIES, HELP_TIPS } from '../../../config/helpContent';
import { defineTool } from '../../lib/budgets';
import { capOutput, paginate, truncate, type Page } from '../../lib/toolOutput';

export const SEARCH_HELP_MAX_PAGE_SIZE = 10;

export const searchHelpTool = defineTool({
  name: 'search_help',
  description:
    "Search Univia's Help Center (guides, featured articles, tips and common topics) for a question or keyword. Returns ranked matches, each with a title, short snippet and link.",
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', minLength: 2, description: 'Words to look for, for example "color contrast" or "demand letter".' },
      page: { type: 'integer', minimum: 1, description: 'Result page to return, starting at 1. Defaults to 1.' },
      page_size: { type: 'integer', minimum: 1, maximum: SEARCH_HELP_MAX_PAGE_SIZE, description: 'Results per page, 1 to 10. Defaults to 10.' },
    },
    required: ['query'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
});

export interface SearchHelpArgs {
  query: string;
  page?: number;
  page_size?: number;
}

export type HelpResultKind = 'category' | 'article' | 'tip' | 'topic';

export interface HelpResult {
  title: string;
  snippet: string;
  link: string;
  kind: HelpResultKind;
}

export type SearchHelpResult = Page<HelpResult> & { suggestion?: string };

interface HelpEntry extends HelpResult {
  description: string;
}

const SNIPPET_MAX = 120;
const HELP_LINK = '/help';

/** Nearest page for help items that describe a specific feature; everything else opens the Help Center. */
const LINKS: Record<string, string> = {
  'demand-letters': '/letters',
  'running-audits': '/audit',
  'quick-audit': '/audit',
  compliance: '/checklist',
  remediation: '/action-plan',
  resources: '/resources',
};

// Words too common to signal relevance on their own.
const STOP_WORDS = new Set(['a', 'an', 'and', 'do', 'for', 'how', 'i', 'in', 'is', 'my', 'of', 'on', 'the', 'to', 'what', 'with']);

const linkFor = (id: string): string => LINKS[id] ?? HELP_LINK;

const ENTRIES: readonly HelpEntry[] = [
  ...HELP_CATEGORIES.map((c) => ({ title: c.title, description: c.description, snippet: c.description, link: linkFor(c.id), kind: 'category' as const })),
  ...FEATURED_ARTICLES.map((a) => ({ title: a.title, description: '', snippet: 'Featured Help Center article.', link: linkFor(a.id), kind: 'article' as const })),
  ...HELP_TIPS.map((t) => ({ title: t.title, description: t.description, snippet: t.description, link: linkFor(t.id), kind: 'tip' as const })),
  ...COMMON_TOPICS.map((topic) => ({ title: topic, description: '', snippet: 'Common Help Center topic.', link: HELP_LINK, kind: 'topic' as const })),
];

function score(entry: HelpEntry, phrase: string, words: readonly string[]): number {
  const title = entry.title.toLowerCase();
  const description = entry.description.toLowerCase();
  let total = 0;
  if (title === phrase) total += 100;
  else if (title.startsWith(phrase)) total += 60;
  else if (title.includes(phrase)) total += 40;
  else if (description.includes(phrase)) total += 20;
  for (const word of words) {
    if (title.includes(word)) total += 6;
    else if (description.includes(word)) total += 3;
  }
  return total;
}

/** Ranks every help entry against `query` (case-insensitive); ties keep source order. */
export function searchHelpContent(query: string): HelpResult[] {
  const phrase = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (phrase.length < 2) return [];
  const words = phrase.split(' ').filter((word) => word.length > 1 && !STOP_WORDS.has(word));
  return ENTRIES.map((entry, index) => ({ entry, index, score: score(entry, phrase, words) }))
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ entry }) => ({ title: entry.title, snippet: truncate(entry.snippet, SNIPPET_MAX), link: entry.link, kind: entry.kind }));
}

/** Executes `search_help`: ranked, paginated and kept within the output budget. */
export function searchHelp({ query, page, page_size }: SearchHelpArgs) {
  const size = Math.min(SEARCH_HELP_MAX_PAGE_SIZE, Math.max(1, page_size ?? SEARCH_HELP_MAX_PAGE_SIZE));
  const result: SearchHelpResult = paginate(searchHelpContent(query), page, size);
  if (result.total_count === 0) {
    result.suggestion = `No help matched "${truncate(query.trim(), 60)}". Try a broader term such as ${COMMON_TOPICS.slice(0, 3)
      .map((topic) => `"${topic}"`)
      .join(', ')}, or call navigate_to_page({ destination: "help" }) to open the Help Center.`;
  }
  return capOutput(result);
}
