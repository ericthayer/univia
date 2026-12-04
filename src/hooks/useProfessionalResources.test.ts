import { describe, expect, it, vi } from 'vitest';
import type { ProfessionalResource } from '../types';

const result: { data: ProfessionalResource[] | null; error: unknown } = { data: [], error: null };

vi.mock('../services/supabaseClient', () => {
  const query = {
    select: () => query,
    order: () => query,
    then: (resolve: (value: typeof result) => void) => resolve(result),
  };
  return { supabase: { from: () => query } };
});

import { filterProfessionalResources, loadProfessionalResources } from './useProfessionalResources';

const base = { verified: true, pro_bono: false, rating: 5, created_at: '', updated_at: '' };
const rows = [
  { ...base, id: '1', name: 'Ada Law', type: 'lawyer', description: 'Title III defense', location: 'Austin, TX', specializations: ['ADA'] },
  { ...base, id: '2', name: 'Build Co', type: 'developer', description: 'Remediation', location: 'Denver, CO', specializations: ['React'] },
] as unknown as ProfessionalResource[];

describe('filterProfessionalResources', () => {
  it('filters by type and a trimmed, case-insensitive term', () => {
    expect(filterProfessionalResources(rows, '', 'all')).toHaveLength(2);
    expect(filterProfessionalResources(rows, '', 'lawyer').map((r) => r.id)).toEqual(['1']);
    expect(filterProfessionalResources(rows, '  react ', 'all').map((r) => r.id)).toEqual(['2']);
    expect(filterProfessionalResources(rows, 'denver', 'lawyer')).toEqual([]);
  });
});

describe('loadProfessionalResources', () => {
  it('returns rows and throws on query errors', async () => {
    result.data = rows;
    result.error = null;
    await expect(loadProfessionalResources()).resolves.toHaveLength(2);
    result.data = null;
    result.error = new Error('boom');
    await expect(loadProfessionalResources()).rejects.toThrow('boom');
  });
});
