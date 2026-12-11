import { PROGRAM_PLANS } from '../../../config/tierConfig';
import type { Tone } from '../../ui/tone';
import type { ProgramStatus } from '../../../services/programs.service';
import { formatProgramDate } from '../formatProgramDate';

/** Renewal opens this many days before a membership ends (run_program_maintenance, my_program_status). */
export const RENEWAL_WINDOW_DAYS = 30;

export type ProgramPlanState = 'active' | 'renewal-open' | 'expired';

export interface ProgramPlanSummary {
  state: ProgramPlanState;
  /** Program display name, e.g. "Education". */
  name: string;
  tone: Tone;
  pill: string;
  /** End date sentence, e.g. "Free until November 29, 2027." */
  ends: string;
  /** Renewal sentence: when it opens, that it is open, or that the plan cannot be renewed. */
  renewal: string;
  /** Label for the link to /programs, when there is something to do there. */
  action: string | null;
}

/** The day renewal opens for a membership ending at `expiresAt`, as an ISO string. */
export function renewalOpensAt(expiresAt: string): string {
  const end = new Date(expiresAt).getTime();
  if (Number.isNaN(end)) return '';
  return new Date(end - RENEWAL_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export interface DescribeProgramPlanOptions {
  /** Show a plan that ran out. Default true. */
  includeEnded?: boolean;
  /**
   * The account goes back to Free when the membership ends: it has no paid
   * subscription and was on Free before. Default false, so copy never promises
   * a downgrade that will not happen.
   */
  lapsesToFree?: boolean;
}

/**
 * Plan-card summary for a free program (Education, Nonprofit & School, Advent).
 * `null` when the account has no membership and, unless `includeEnded`, no
 * plan that ran out. Declined or revoked plans are shown on /programs only.
 */
export function describeProgramPlan(
  status: ProgramStatus,
  { includeEnded = true, lapsesToFree = false }: DescribeProgramPlanOptions = {},
): ProgramPlanSummary | null {
  const { membership, last_closed: closed } = status;

  if (membership) {
    const name = PROGRAM_PLANS[membership.track].name;
    const end = formatProgramDate(membership.expires_at);
    if (membership.track === 'advent') {
      return {
        state: 'active',
        name,
        tone: 'success',
        pill: 'Active',
        ends: `Free until ${end}.`,
        renewal: lapsesToFree
          ? 'This free year can’t be renewed. When it ends, your account moves to the Free plan; your sites and history are kept.'
          : 'This free year can’t be renewed. Your sites and history are kept when it ends.',
        action: null,
      };
    }
    if (membership.renewal_open) {
      return {
        state: 'renewal-open',
        name,
        tone: 'warning',
        pill: 'Renew soon',
        ends: `Free until ${end}.`,
        renewal: 'Renewal is open. Renewing adds 12 months to the time you have left.',
        action: 'Renew your plan',
      };
    }
    return {
      state: 'active',
      name,
      tone: 'success',
      pill: 'Active',
      ends: `Free until ${end}.`,
      renewal: `Renewal opens on ${formatProgramDate(renewalOpensAt(membership.expires_at))}.`,
      action: null,
    };
  }

  if (includeEnded && closed?.status === 'expired') {
    const name = PROGRAM_PLANS[closed.track].name;
    const end = closed.expires_at ? formatProgramDate(closed.expires_at) : '';
    return {
      state: 'expired',
      name,
      tone: 'neutral',
      pill: 'Ended',
      ends: end ? `Ended on ${end}.` : 'This plan has ended.',
      renewal: 'Your account is on the Free plan; your sites and history are kept.',
      action: closed.track === 'advent' ? null : 'Apply again',
    };
  }

  return null;
}
