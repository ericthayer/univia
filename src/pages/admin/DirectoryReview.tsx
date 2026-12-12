import { useCallback, useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import ToggleButton from '@mui/material/ToggleButton';
import { useSearchParams } from 'react-router-dom';
import { BezelCard } from '../../components/ui/BezelCard/BezelCard';
import { EmptyState } from '../../components/ui/EmptyState/EmptyState';
import { PageCanvas } from '../../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../../components/ui/PageHeader/PageHeader';
import { SegmentedToggleGroup } from '../../components/ui/SegmentedToggleGroup/SegmentedToggleGroup';
import { ListingReviewCard } from '../../components/resources/ListingReviewCard/ListingReviewCard';
import { listListingsForReview, type AdminListing, type AdminListingFilter } from '../../services/directory.service';
import { controlRadius } from '../../theme/tokens';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; items: AdminListing[] };

const FILTERS: ReadonlyArray<{ value: AdminListingFilter; label: string; empty: string }> = [
  { value: 'pending', label: 'Needs review', empty: 'No listings are waiting.' },
  { value: 'live', label: 'Live', empty: 'No live listings yet.' },
  { value: 'other', label: 'Other', empty: 'No listings waiting on changes, rejected, suspended or withdrawn.' },
];

const parseFilter = (value: string | null): AdminListingFilter => (value === 'live' || value === 'other' ? value : 'pending');

/**
 * Admin queue for the professional directory. Each action runs through an
 * admin-only database function (20261212190000_professional_directory).
 */
export default function DirectoryReview() {
  const [params, setParams] = useSearchParams();
  const filter = parseFilter(params.get('filter'));
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const latestRequest = useRef(0);

  // Cards from an earlier filter can still finish an action after the admin
  // switches tabs, so refresh always reloads the filter on screen now.
  const currentFilter = useRef(filter);
  currentFilter.current = filter;

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    const requested = currentFilter.current;
    setLoad({ status: 'loading' });
    const result = await listListingsForReview(requested);
    // A slower response for a previous filter must not replace the current list.
    if (request !== latestRequest.current || requested !== currentFilter.current) return;
    setLoad(result.ok ? { status: 'ready', items: result.value } : { status: 'error', message: result.message });
  }, []);

  useEffect(() => {
    void refresh();
  }, [filter, refresh]);

  const current = FILTERS.find((entry) => entry.value === filter) ?? FILTERS[0];

  return (
    <PageCanvas>
      <PageHeader
        eyebrow="Admin"
        title="Directory listings"
        titleComponent="h1"
        description="Check every credential before approving: attorneys in their state bar's attorney search (active, in good standing), IAAP certifications with IAAP, and portfolio links by opening them. Only the credentials you tick are shown publicly. Approved listings last 12 months."
        actions={
          <SegmentedToggleGroup
            exclusive
            value={filter}
            onChange={(_event, next: AdminListingFilter | null) => {
              if (!next) return;
              setParams((existing) => {
                const updated = new URLSearchParams(existing);
                if (next === 'pending') updated.delete('filter');
                else updated.set('filter', next);
                return updated;
              }, { replace: true });
            }}
            aria-label="Show listings"
          >
            {FILTERS.map((entry) => (
              <ToggleButton key={entry.value} value={entry.value}>
                {entry.label}
              </ToggleButton>
            ))}
          </SegmentedToggleGroup>
        }
      />

      {load.status === 'loading' && (
        <Box role="status" sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress aria-label="Loading listings" />
        </Box>
      )}

      {load.status === 'error' && (
        <BezelCard>
          <EmptyState
            icon="error"
            title="Listings could not be loaded"
            description={load.message}
            action={<Button variant="outlined" onClick={() => void refresh()} sx={{ borderRadius: controlRadius }}>Retry</Button>}
            compact
          />
        </BezelCard>
      )}

      {load.status === 'ready' && load.items.length === 0 && (
        <BezelCard>
          <EmptyState icon="inbox" title={current.empty} compact />
        </BezelCard>
      )}

      {load.status === 'ready' && load.items.length > 0 && (
        <Box component="ul" aria-label={current.label} sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 3, maxWidth: 880 }}>
          {load.items.map((item) => (
            <Box component="li" key={item.id}>
              <ListingReviewCard listing={item} onChanged={() => void refresh()} />
            </Box>
          ))}
        </Box>
      )}
    </PageCanvas>
  );
}
