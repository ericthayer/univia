import { defineTool } from '../../lib/budgets';
import { availableDestinations, DESTINATIONS, destinationForPath, type AccessState } from './destinations';

export const getPageContextTool = defineTool({
  name: 'get_page_context',
  description:
    'Describe the page the user is on: its title, path, what they can do there, and which destinations they can navigate to now with navigate_to_page.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
});

export interface PageContext {
  path: string;
  title: string;
  actions: string[];
  available_destinations: string[];
}

const UNKNOWN_PAGE_ACTIONS = ['Use navigate_to_page to open a known page, or search_help to find guidance'];

/** Describes `pathname` for an agent, with the user's gates applied. */
export function describePage(pathname: string, access: AccessState): PageContext {
  const destination = destinationForPath(pathname);
  const info = destination ? DESTINATIONS[destination] : undefined;
  return {
    path: pathname,
    title: info?.title ?? 'Univia',
    actions: info ? [...info.actions] : UNKNOWN_PAGE_ACTIONS,
    available_destinations: availableDestinations(access),
  };
}
