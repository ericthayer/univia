import { describe, expect, it } from 'vitest';
import { summarizeGuestTraffic } from './guestTraffic';

describe('summarizeGuestTraffic', () => {
  it('orders segments, computes shares, and keeps likely people even at zero', () => {
    const summary = summarizeGuestTraffic([
      { segment: 'lighthouse', guests: 75, active: 0 },
      { segment: 'headless', guests: 25, active: 1 },
    ]);

    expect(summary.totalGuests).toBe(100);
    expect(summary.totalActive).toBe(1);
    expect(summary.likelyPeople).toBe(0);
    expect(summary.segments.map((s) => [s.segment, s.share])).toEqual([
      ['browser', 0],
      ['lighthouse', 75],
      ['headless', 25],
    ]);
  });

  it('returns zero shares when there are no guests', () => {
    const summary = summarizeGuestTraffic([]);
    expect(summary.totalGuests).toBe(0);
    expect(summary.segments).toEqual([
      { segment: 'browser', label: 'Likely people', guests: 0, active: 0, share: 0 },
    ]);
  });
});
