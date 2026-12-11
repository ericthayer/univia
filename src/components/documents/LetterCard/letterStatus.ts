import type { DemandLetter } from '../../../types';
import type { Tone } from '../../ui/tone';

/** Chip color, status pill and deadline helpers for demand letters (shared by LetterCard). */
type LetterStatus = NonNullable<DemandLetter['status']>;
type ChipColor = 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning';

export function getRiskColor(risk?: string): ChipColor {
  switch (risk) {
    case 'critical':
      return 'error';
    case 'high':
      return 'warning';
    case 'medium':
      return 'info';
    case 'low':
      return 'success';
    default:
      return 'default';
  }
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
