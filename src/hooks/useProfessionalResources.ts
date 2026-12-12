import { useEffect, useMemo, useState } from 'react';
import { listPublicListings } from '../services/directory.service';
import { LISTING_CATEGORIES, MIN_PUBLIC_LISTINGS, serviceLabel } from '../config/directoryConfig';
import type { ProfessionalResource } from '../types';

export type ResourceTypeFilter = ProfessionalResource['category'] | 'all';
/** 'all', 'remote', or a two-letter state code. */
export type ResourceAreaFilter = string;

export interface ProfessionalResourcesState {
  loading: boolean;
  /** Listings on show before filtering; 0 means the directory is empty or not yet published. */
  total: number;
  filtered: ProfessionalResource[];
  proBono: ProfessionalResource[];
  paid: ProfessionalResource[];
  /** States that at least one listing serves, for the area filter. */
  states: string[];
  hasRemote: boolean;
}

function matchesSearch(resource: ProfessionalResource, term: string): boolean {
  if (!term) return true;
  const needle = term.toLowerCase();
  return [
    resource.name,
    resource.organization,
    resource.description,
    resource.location,
    LISTING_CATEGORIES[resource.category]?.label,
    ...resource.service_states,
    ...resource.services.map(serviceLabel),
  ].some(
    (field) => field?.toLowerCase().includes(needle)
  );
}

/**
 * A state filter keeps listings that name the state. Remote auditors,
 * developers and consultants serve every state; attorneys only the states
 * they are admitted in, so remote does not widen their area.
 */
export function matchesArea(resource: ProfessionalResource, area: ResourceAreaFilter): boolean {
  if (area === 'all') return true;
  if (area === 'remote') return resource.remote;
  return resource.service_states.includes(area) || (resource.remote && resource.category !== 'ada_attorney');
}

/** Loads the approved listings once and derives the filtered views. */
export function useProfessionalResources(
  searchTerm: string,
  typeFilter: ResourceTypeFilter,
  areaFilter: ResourceAreaFilter = 'all',
): ProfessionalResourcesState {
  const [resources, setResources] = useState<ProfessionalResource[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await listPublicListings();
      if (cancelled) return;
      setResources(data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return useMemo(() => {
    const published = resources.length >= MIN_PUBLIC_LISTINGS ? resources : [];
    const term = searchTerm.trim();
    const filtered = published.filter(
      (r) => (typeFilter === 'all' || r.category === typeFilter) && matchesArea(r, areaFilter) && matchesSearch(r, term)
    );
    return {
      loading,
      total: published.length,
      filtered,
      proBono: filtered.filter((r) => r.pro_bono),
      paid: filtered.filter((r) => !r.pro_bono),
      states: [...new Set(published.flatMap((r) => r.service_states))].sort(),
      hasRemote: published.some((r) => r.remote),
    };
  }, [resources, loading, searchTerm, typeFilter, areaFilter]);
}
