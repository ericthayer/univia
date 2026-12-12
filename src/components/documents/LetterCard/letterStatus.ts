import type { DemandLetter } from '../../../types';
import type { Tone } from '../../ui/tone';

/** Status, urgency and deadline pill helpers for demand letters (shared by LetterCard). */
type LetterStatus = NonNullable<DemandLetter['status']>;

/**
 * Urgency tone by risk level. Same mapping the MUI chip colors used; an
 * unknown or missing level stays neutral.
 */
const RISK_TONE: Record<string, Tone> = {
  critical: 'error',
  high: 'warning',
  medium: 'info',
  low: 'success',
};

export function getRiskTone(risk?: string): Tone {
  return risk !== undefined && Object.prototype.hasOwnProperty.call(RISK_TONE, risk) ? RISK_TONE[risk] : 'neutral';
}

/** Deadline pill tone: a week or less is an error, otherwise a warning. */
export function getDeadlineTone(daysLeft: number): Tone {
  return daysLeft <= 7 ? 'error' : 'warning';
}

export interface LetterStatusPill {
  label: string;
  tone: Tone;
}

/**
 * Status pill for a letter: sentence-case label (TonePill renders it in caps)
 * and the shared tone. Responded was MUI `primary`, which is the monochrome
 * brand, so it maps to `neutral`. Missing or unknown statuses read as pending.
 */
const LETTER_STATUS: Record<LetterStatus, LetterStatusPill> = {
  pending: { label: 'Pending', tone: 'warning' },
  reviewed: { label: 'Reviewed', tone: 'info' },
  responded: { label: 'Responded', tone: 'neutral' },
  resolved: { label: 'Resolved', tone: 'success' },
};

function isLetterStatus(status?: string): status is LetterStatus {
  return status !== undefined && Object.prototype.hasOwnProperty.call(LETTER_STATUS, status);
}

export function getStatusPill(status?: string): LetterStatusPill {
  return isLetterStatus(status) ? LETTER_STATUS[status] : LETTER_STATUS.pending;
}

export function getDaysUntilDeadline(deadline?: string): number | null {
  if (!deadline) return null;
  const today = new Date();
  const deadlineDate = new Date(deadline);
  const diffTime = deadlineDate.getTime() - today.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}
