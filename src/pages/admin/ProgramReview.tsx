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
import { ProgramReviewCard } from '../../components/programs/ProgramReviewCard/ProgramReviewCard';
import { listProgramApplications, type AdminApplication, type AdminFilter } from '../../services/programs.service';
import { controlRadius } from '../../theme/tokens';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; items: AdminApplication[] };

const FILTERS: ReadonlyArray<{ value: AdminFilter; label: string; empty: string }> = [
  { value: 'pending', label: 'Needs review', empty: 'No applications are waiting.' },
  { value: 'active', label: 'Active', empty: 'No active free plans yet.' },
  { value: 'closed', label: 'Closed', empty: 'No declined, ended or withdrawn applications.' },
];

const parseFilter = (value: string | null): AdminFilter =>
  value === 'active' || value === 'closed' ? value : 'pending';

/**
 * Admin queue for free Education and Nonprofit & School plans. Approving
 * grants Monitor for 12 months; every action runs through an admin-only
 * database function.
 */
export default function ProgramReview() {
  const [params, setParams] = useSearchParams();
  const filter = parseFilter(params.get('filter'));
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoad({ status: 'loading' });
    const result = await listProgramApplications(filter);
    // A slower response for a previous filter must not replace the current list.
    if (request !== latestRequest.current) return;
    setLoad(result.ok ? { status: 'ready', items: result.value } : { status: 'error', message: result.message });
  }, [filter]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const current = FILTERS.find((entry) => entry.value === filter) ?? FILTERS[0];

  return (
    <PageCanvas>
      <PageHeader
        eyebrow="Admin"
        title="Free plan applications"
        titleComponent="h1"
        description="Check each organization before approving: the EIN in the IRS Tax Exempt Organization Search for nonprofits, the NCES search for schools, and whether the applicant's email matches the website. Approved plans last 12 months."
        actions={
          <SegmentedToggleGroup
            exclusive
            value={filter}
            onChange={(_event, next: AdminFilter | null) => {
              if (!next) return;
              setParams((existing) => {
                const updated = new URLSearchParams(existing);
                if (next === 'pending') updated.delete('filter');
                else updated.set('filter', next);
                return updated;
              }, { replace: true });
            }}
            aria-label="Show applications"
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
          <CircularProgress aria-label="Loading applications" />
        </Box>
      )}

      {load.status === 'error' && (
        <BezelCard>
          <EmptyState
            icon="error"
            title="Applications could not be loaded"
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
              <ProgramReviewCard application={item} onChanged={() => void refresh()} />
            </Box>
          ))}
        </Box>
      )}
    </PageCanvas>
  );
}
