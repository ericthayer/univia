import { describe, expect, it } from 'vitest';
import { getStatusPill } from './letterStatus';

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
