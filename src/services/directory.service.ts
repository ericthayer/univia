import { supabase } from './supabaseClient';
import type { ProfessionalResource } from '../types';

/**
 * Professional directory. Every read and write is a SECURITY DEFINER function
 * (supabase/migrations/20261212190000_professional_directory.sql); browsers
 * never read professional_resources directly.
 */

/** Approved, current listings with only their verified credentials. Readable signed out. */
export async function listPublicListings(): Promise<ProfessionalResource[]> {
  const { data, error } = await supabase.rpc('list_professional_listings');
  if (error) {
    console.error('Error loading professional listings:', error);
    return [];
  }
  return (data ?? []) as ProfessionalResource[];
}
