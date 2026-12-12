import { GUEST_SEGMENTS, GuestSegment, GuestSegmentCount } from '../services/guestTraffic.service';

export const GUEST_SEGMENT_LABELS: Record<GuestSegment, string> = {
  browser: 'Likely people',
  team: 'Team and QA',
  lighthouse: 'Lighthouse runs',
  headless: 'Headless browsers',
  crawler: 'Crawlers and scripts',
  unknown: 'No session data',
};

export interface GuestSegmentSummary extends GuestSegmentCount {
  label: string;
  /** Whole-number share of all guests, 0 to 100. */
  share: number;
}

export interface GuestTrafficSummary {
  totalGuests: number;
  totalActive: number;
  likelyPeople: number;
  segments: GuestSegmentSummary[];
}

/**
 * Fills every segment in a fixed order (zero when absent) so the card layout
 * stays stable between loads.
 */
export function summarizeGuestTraffic(rows: readonly GuestSegmentCount[]): GuestTrafficSummary {
  const bySegment = new Map(rows.map((row) => [row.segment, row]));
  const totalGuests = rows.reduce((sum, row) => sum + row.guests, 0);
  const totalActive = rows.reduce((sum, row) => sum + row.active, 0);

  const segments = GUEST_SEGMENTS.map((segment): GuestSegmentSummary => {
    const row = bySegment.get(segment);
    const guests = row?.guests ?? 0;
    return {
      segment,
      label: GUEST_SEGMENT_LABELS[segment],
      guests,
      active: row?.active ?? 0,
      share: totalGuests === 0 ? 0 : Math.round((guests / totalGuests) * 100),
    };
  }).filter((summary) => summary.guests > 0 || summary.segment === 'browser');

  return {
    totalGuests,
    totalActive,
    likelyPeople: bySegment.get('browser')?.guests ?? 0,
    segments,
  };
}
