import { supabase } from './supabaseClient';

const PLAN_STATUSES = ['not_started', 'in_progress', 'completed', 'blocked'] as const;

export interface ActionPlanCounts {
  total: number;
  not_started: number;
  in_progress: number;
  completed: number;
  blocked: number;
}

/** Counts statuses only, never user-authored action-plan titles or notes. */
export async function loadActionPlanCounts(userId: string, signal: AbortSignal): Promise<ActionPlanCounts | null> {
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
