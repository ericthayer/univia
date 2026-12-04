import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../services/supabaseClient';
import type { ProfessionalResource } from '../types';

export type ResourceTypeFilter = ProfessionalResource['type'] | 'all';

export interface ProfessionalResourcesState {
  loading: boolean;
  /** Total listings before filtering; 0 means the directory itself is empty. */
  total: number;
  filtered: ProfessionalResource[];
  proBono: ProfessionalResource[];
  paid: ProfessionalResource[];
}

/**
 * Fetches the vetted directory, verified and highest-rated first.
 * Throws when the query fails so callers can decide how to recover.
 */
export async function loadProfessionalResources(): Promise<ProfessionalResource[]> {
  const { data, error } = await supabase
    .from('professional_resources')
    .select('*')
    .order('verified', { ascending: false })
    .order('rating', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

function matchesSearch(resource: ProfessionalResource, needle: string): boolean {
  if (!needle) return true;
  return [resource.name, resource.description, resource.location, ...(resource.specializations ?? [])].some(
    (field) => field?.toLowerCase().includes(needle)
  );
}

/** Filters listings by type and a case-insensitive search over name, description, location and specializations. */
export function filterProfessionalResources(
  resources: ReadonlyArray<ProfessionalResource>,
  searchTerm: string,
  typeFilter: ResourceTypeFilter
): ProfessionalResource[] {
  const needle = searchTerm.trim().toLowerCase();
  return resources.filter((r) => (typeFilter === 'all' || r.type === typeFilter) && matchesSearch(r, needle));
}

/** Loads the vetted directory once and derives the filtered views. */
export function useProfessionalResources(searchTerm: string, typeFilter: ResourceTypeFilter): ProfessionalResourcesState {
  const [resources, setResources] = useState<ProfessionalResource[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let rows: ProfessionalResource[] = [];
      try {
        rows = await loadProfessionalResources();
      } catch (error) {
        if (cancelled) return;
        console.error('Error loading resources:', error);
      }
      if (cancelled) return;
      setResources(rows);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return useMemo(() => {
    const filtered = filterProfessionalResources(resources, searchTerm, typeFilter);
    return {
      loading,
      total: resources.length,
      filtered,
      proBono: filtered.filter((r) => r.pro_bono),
      paid: filtered.filter((r) => !r.pro_bono),
    };
  }, [resources, loading, searchTerm, typeFilter]);
}
