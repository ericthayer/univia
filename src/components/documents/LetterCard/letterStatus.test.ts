import { describe, expect, it } from 'vitest';
import { getDeadlineTone, getRiskTone, getStatusPill } from './letterStatus';

describe('getStatusPill', () => {
  it.each([
    ['pending', 'Pending', 'warning'],
    ['reviewed', 'Reviewed', 'info'],
    ['responded', 'Responded', 'neutral'],
    ['resolved', 'Resolved', 'success'],
  ])('maps %s to a sentence-case label and the shared tone', (status, label, tone) => {
    expect(getStatusPill(status)).toEqual({ label, tone });
  });

  it('treats a missing status as pending', () => {
    expect(getStatusPill(undefined)).toEqual({ label: 'Pending', tone: 'warning' });
  });

  it('treats an unknown status as pending instead of echoing raw data', () => {
    expect(getStatusPill('archived')).toEqual({ label: 'Pending', tone: 'warning' });
    expect(getStatusPill('toString')).toEqual({ label: 'Pending', tone: 'warning' });
  });
});

describe('getRiskTone', () => {
  it.each([
    ['critical', 'error'],
    ['high', 'warning'],
    ['medium', 'info'],
    ['low', 'success'],
  ])('maps %s to %s', (risk, tone) => {
    expect(getRiskTone(risk)).toBe(tone);
  });

  it('keeps a missing or unknown level neutral', () => {
    expect(getRiskTone(undefined)).toBe('neutral');
    expect(getRiskTone('toString')).toBe('neutral');
  });
});

describe('getDeadlineTone', () => {
  it('is an error within a week and a warning after', () => {
    expect(getDeadlineTone(7)).toBe('error');
    expect(getDeadlineTone(8)).toBe('warning');
  });
});
