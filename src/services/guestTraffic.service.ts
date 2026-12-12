import { supabase } from './supabaseClient';

/**
 * Guest (anonymous auth user) traffic by segment, from the admin-only
 * admin_guest_traffic function
 * (supabase/migrations/20261212170000_admin_guest_traffic.sql).
 */

export const GUEST_SEGMENTS = ['browser', 'team', 'lighthouse', 'headless', 'crawler', 'unknown'] as const;

export type GuestSegment = (typeof GUEST_SEGMENTS)[number];

export interface GuestSegmentCount {
  segment: GuestSegment;
  guests: number;
  /** Guests with a saved audit or demand letter (Analyze Report saves nothing). */
  active: number;
}

export type GuestTrafficResult =
  | { ok: true; value: GuestSegmentCount[] }
  | { ok: false; message: string };

interface GuestTrafficRow {
  segment: string;
  guests: number;
  active: number;
}

function isGuestSegment(value: string): value is GuestSegment {
  return (GUEST_SEGMENTS as readonly string[]).includes(value);
}

export async function getGuestTraffic(days: number = 30): Promise<GuestTrafficResult> {
  const { data, error } = await supabase.rpc('admin_guest_traffic', { p_days: days });
  if (error) {
    return { ok: false, message: 'Guest traffic could not be loaded.' };
  }
  const rows = (data ?? []) as GuestTrafficRow[];
  return {
    ok: true,
    value: rows
      .filter((row) => isGuestSegment(row.segment))
      .map((row) => ({ segment: row.segment as GuestSegment, guests: row.guests, active: row.active })),
  };
}
