import { useEffect, useMemo, useState } from 'react';
import { listPublicListings } from '../services/directory.service';
import { LISTING_CATEGORIES, serviceLabel } from '../config/directoryConfig';
import type { ProfessionalResource } from '../types';

export type ResourceTypeFilter = ProfessionalResource['category'] | 'all';

export interface ProfessionalResourcesState {
  loading: boolean;
  /** Total listings before filtering; 0 means the directory itself is empty. */
  total: number;
  filtered: ProfessionalResource[];
  proBono: ProfessionalResource[];
  paid: ProfessionalResource[];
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

/** Loads the approved listings once and derives the filtered views. */
export function useProfessionalResources(searchTerm: string, typeFilter: ResourceTypeFilter): ProfessionalResourcesState {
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
    const term = searchTerm.trim();
    const filtered = resources.filter(
      (r) => (typeFilter === 'all' || r.category === typeFilter) && matchesSearch(r, term)
    );
    return {
      loading,
      total: resources.length,
      filtered,
      proBono: filtered.filter((r) => r.pro_bono),
      paid: filtered.filter((r) => !r.pro_bono),
    };
  }, [resources, loading, searchTerm, typeFilter]);
}
