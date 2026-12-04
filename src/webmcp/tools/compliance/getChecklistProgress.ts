import { useRef } from 'react';
import { useWebMCP } from 'use-webmcp-tool';
import { WCAG_CHECKLIST, type ChecklistCategory } from '../../../config/wcagChecklist';
import { useAuth } from '../../../contexts/AuthContext';
import { supabase } from '../../../services/supabaseClient';
import { defineTool } from '../../lib/budgets';
import { toolError } from '../../lib/errors';
import { capOutput, paginate } from '../../lib/toolOutput';

/** localStorage key written by `useWCAGProgress`. */
export const CHECKLIST_PROGRESS_KEY = 'wcag_checklist_progress';

const LEVELS = ['A', 'AA', 'AAA'] as const;
const PLAN_STATUSES = ['not_started', 'in_progress', 'completed', 'blocked'] as const;

export const getChecklistProgressTool = defineTool({
  name: 'get_checklist_progress',
  description:
    "Shows the user's WCAG compliance checklist progress: items completed overall, by conformance level and by category, plus action plan task counts when signed in. Use it when the user asks how far along they are or what is left to do. Give a category to list its remaining items.",
  inputSchema: {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        description: 'Checklist category name or id, for example Keyboard or forms. Omit for the overall summary.',
      },
      page: {
        type: 'integer',
        minimum: 1,
        description: 'Page of remaining items when a category is given. Defaults to 1.',
      },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
});

interface ChecklistProgressArgs {
  category?: string;
  page?: number;
}

type CompletedMap = Record<string, { completed?: boolean } | undefined>;

interface ActionPlanCounts {
  total: number;
  not_started: number;
  in_progress: number;
  completed: number;
  blocked: number;
}

/** Reads checklist progress the same way `useWCAGProgress` does; corrupt data counts as none. */
function readProgress(): CompletedMap {
  try {
    const raw = localStorage.getItem(CHECKLIST_PROGRESS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as CompletedMap) : {};
  } catch {
    return {};
  }
}

const normalize = (value: string) => value.trim().toLowerCase().replace(/[\s_-]+/g, ' ');

function findCategory(query: string): ChecklistCategory {
  const wanted = normalize(query);
  const match = WCAG_CHECKLIST.find((category) => normalize(category.id) === wanted || normalize(category.name) === wanted);
  if (!match) {
    throw toolError(`No checklist category matches "${query.slice(0, 40)}". Categories: ${WCAG_CHECKLIST.map((c) => c.name).join(', ')}.`);
  }
  return match;
}

function countCategory(category: ChecklistCategory, progress: CompletedMap) {
  const completed = category.items.filter((item) => progress[item.id]?.completed === true).length;
  return { completed, total: category.items.length };
}

async function loadActionPlanCounts(userId: string, signal: AbortSignal): Promise<ActionPlanCounts | null> {
  try {
    const { data, error } = await supabase.from('action_plans').select('status').eq('user_id', userId).abortSignal(signal);
    if (error || !data) return null;
    const counts: ActionPlanCounts = { total: data.length, not_started: 0, in_progress: 0, completed: 0, blocked: 0 };
    for (const row of data as { status?: string }[]) {
      const status = PLAN_STATUSES.find((s) => s === row.status);
      if (status) counts[status] += 1;
    }
    return counts;
  } catch {
    return null;
  }
}

/** Registers `get_checklist_progress` (public, read-only). */
export function useGetChecklistProgressTool(): void {
  const { user, isRegistered } = useAuth();
  // Read the latest auth state at call time without re-registering the tool.
  const authRef = useRef({ userId: user?.id ?? null, isRegistered });
  authRef.current = { userId: user?.id ?? null, isRegistered };

  useWebMCP<ChecklistProgressArgs, object>({
    ...getChecklistProgressTool,
    execute: async ({ category, page }, { signal }) => {
      const progress = readProgress();

      if (category !== undefined && category !== null && String(category).trim() !== '') {
        const match = findCategory(String(category));
        const remaining = match.items
          .filter((item) => progress[item.id]?.completed !== true)
          .map((item) => ({ title: item.title, level: item.level, wcag: item.wcagCriteria }));
        const result = paginate(remaining, page ?? 1);
        const lastPage = Math.max(1, Math.ceil(remaining.length / result.page_size));
        if (result.page > lastPage) throw toolError(`Page ${result.page} is past the end. The last page is ${lastPage}.`);
        return capOutput({
          category: match.name,
          ...countCategory(match, progress),
          items: result.items,
          remaining_count: result.total_count,
          page: result.page,
          next_page: result.next_page,
        });
      }

      const items = WCAG_CHECKLIST.flatMap((c) => c.items);
      const completed = items.filter((item) => progress[item.id]?.completed === true).length;
      const byLevel: Record<string, { completed: number; total: number }> = {};
      for (const level of LEVELS) {
        const levelItems = items.filter((item) => item.level === level);
        if (levelItems.length === 0) continue;
        byLevel[level] = {
          completed: levelItems.filter((item) => progress[item.id]?.completed === true).length,
          total: levelItems.length,
        };
      }

      const { userId, isRegistered: registered } = authRef.current;
      let actionPlan: ActionPlanCounts | null = null;
      let actionPlanNote: string | undefined;
      if (userId && registered) {
        actionPlan = await loadActionPlanCounts(userId, signal);
        if (!actionPlan) actionPlanNote = 'Action plan counts could not be loaded right now.';
      } else {
        actionPlanNote = 'Sign in with a registered account to track an action plan.';
      }

      return capOutput({
        completed,
        total: items.length,
        percent: items.length ? Math.round((completed / items.length) * 100) : 0,
        by_level: byLevel,
        categories: WCAG_CHECKLIST.map((c) => ({ category: c.name, ...countCategory(c, progress) })),
        action_plan: actionPlan,
        ...(actionPlanNote ? { action_plan_note: actionPlanNote } : {}),
      });
    },
  });
}
