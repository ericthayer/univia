import { defineTool } from '../../lib/budgets';
import { DESTINATION_NAMES } from './destinations';

/** How long `navigate_to_page` waits for the route to change. */
export const NAVIGATION_TIMEOUT_MS = 5000;

export const navigateToPageTool = defineTool({
  name: 'navigate_to_page',
  description:
    'Take the user to a page in Univia, for example the site audit, letter analysis, checklist, Monitor, help or pricing. Resolves after the page has changed. Some pages need a signed-in account or a Monitor plan; if so, the error says what to do next.',
  inputSchema: {
    type: 'object',
    properties: {
      destination: {
        type: 'string',
        enum: DESTINATION_NAMES,
        description: 'The page to open. Use get_page_context to see which destinations the user can open now.',
      },
    },
    required: ['destination'],
    additionalProperties: false,
  },
});

export interface NavigateToPageArgs {
  destination?: unknown;
}

export interface NavigateToPageResult {
  path: string;
  title: string;
}
