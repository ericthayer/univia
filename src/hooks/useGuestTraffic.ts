import { useEffect, useState } from 'react';
import { getGuestTraffic } from '../services/guestTraffic.service';
import { GuestTrafficSummary, summarizeGuestTraffic } from '../utils/guestTraffic';

export interface GuestTrafficState {
  summary: GuestTrafficSummary | null;
  loading: boolean;
  error: string | null;
}

/** Loads the admin guest traffic breakdown once `enabled` is true. */
export function useGuestTraffic(enabled: boolean, days: number = 30): GuestTrafficState {
  const [state, setState] = useState<GuestTrafficState>({ summary: null, loading: enabled, error: null });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    setState((current) => ({ ...current, loading: true, error: null }));
    void getGuestTraffic(days).then((result) => {
      if (cancelled) return;
      setState(
        result.ok
          ? { summary: summarizeGuestTraffic(result.value), loading: false, error: null }
          : { summary: null, loading: false, error: result.message },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, days]);

  return state;
}
