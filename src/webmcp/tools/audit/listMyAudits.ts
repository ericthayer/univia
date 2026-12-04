import { useRef } from 'react';
import { useWebMCP } from 'use-webmcp-tool';
import { useAuth } from '../../../contexts/AuthContext';
import { defineTool } from '../../lib/budgets';
import { toolError } from '../../lib/errors';
import { capOutput, paginate, truncate } from '../../lib/toolOutput';
import { dateOnly, fetchAuditRows, groupRuns } from './auditData';

export const listMyAuditsTool = defineTool({
  name: 'list_my_audits',
  description:
    'Lists the websites the signed-in user has audited, newest first, with the date and accessibility score. Use to answer what has been audited before, or to find an address before asking for a summary.',
  inputSchema: {
    type: 'object',
    properties: {
      page: {
        type: 'integer',
        minimum: 1,
        description: 'Page of results, 10 audits per page. Defaults to 1.',
      },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, untrustedContentHint: true },
});

interface ListMyAuditsArgs {
  page?: number;
}

/** Registers `list_my_audits` for registered (non-anonymous) users only. */
export function useListMyAuditsTool(): void {
  const { user, isRegistered } = useAuth();
  const userIdRef = useRef<string | null>(user?.id ?? null);
  userIdRef.current = user?.id ?? null;

  useWebMCP<ListMyAuditsArgs, object>({
    ...listMyAuditsTool,
    enabled: isRegistered && !!user,
    execute: async ({ page }, { signal }) => {
      const userId = userIdRef.current;
      if (!userId) throw toolError('Sign in with a registered account to see your audit history.');
      const runs = groupRuns(await fetchAuditRows(userId, signal));
      const items = runs.map((run) => ({
        url: truncate(run.url, 200),
        audited_at: dateOnly(run.createdAt),
        accessibility_score: run.primary.accessibility_score,
        devices: run.devices,
      }));
      const result = paginate(items, page ?? 1);
      if (items.length > 0 && result.items.length === 0) {
        const lastPage = Math.ceil(items.length / result.page_size);
        throw toolError(`Page ${result.page} is past the end. The last page is ${lastPage}.`);
      }
      return capOutput(result);
    },
  });
}
