import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
import Skeleton from '@mui/material/Skeleton';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { ListingCategory } from '../../../types';
import { CATEGORY_ORDER, LISTING_CATEGORIES, US_STATES } from '../../../config/directoryConfig';
import { useProfessionalResources, type ResourceAreaFilter, type ResourceTypeFilter } from '../../../hooks/useProfessionalResources';
import Icon from '../../ui/Icon';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { EmptyState } from '../../ui/EmptyState/EmptyState';
import { SectionHeader } from '../../ui/SectionHeader/SectionHeader';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import { FilterSelect } from '../../admin/FilterSelect/FilterSelect';
import { srOnly } from '../../ui/srOnly';
import { ResourceCard } from '../ResourceCard/ResourceCard';
import { CardGrid } from '../../ui/CardGrid/CardGrid';

const TYPE_OPTIONS = [
  { value: 'all', label: 'All Types' },
  ...CATEGORY_ORDER.map((category) => ({ value: category, label: LISTING_CATEGORIES[category].plural })),
];

/** Supabase-backed list of vetted professionals, with search, type filter, and two distinct empty states. */
export function ResourceDirectory() {
  const [searchTerm, setSearchTerm] = useState('');
  // Type and Area live in the URL (?type=, ?area=) so a filtered view can be reloaded or shared.
  const [params, setParams] = useSearchParams();
  const typeParam = params.get('type');
  const typeFilter: ResourceTypeFilter = CATEGORY_ORDER.includes(typeParam as ListingCategory) ? (typeParam as ListingCategory) : 'all';
  const areaParam = params.get('area')?.toUpperCase() ?? '';
  const areaFilter: ResourceAreaFilter = areaParam === 'REMOTE' ? 'remote' : areaParam in US_STATES ? areaParam : 'all';
  const setParam = (key: 'type' | 'area', value: string) =>
    setParams((existing) => {
      const next = new URLSearchParams(existing);
      if (value === 'all') next.delete(key);
      else next.set(key, value);
      return next;
    }, { replace: true });
  const setTypeFilter = (value: ResourceTypeFilter) => setParam('type', value);
  const setAreaFilter = (value: ResourceAreaFilter) => setParam('area', value);
  const { loading, total, filtered, proBono, paid, states, hasRemote } = useProfessionalResources(searchTerm, typeFilter, areaFilter);
  const areaOptions = [
    { value: 'all', label: 'All Areas' },
    ...(hasRemote ? [{ value: 'remote', label: 'Remote' }] : []),
    ...states
      .map((code) => ({ value: code, label: US_STATES[code] ?? code }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ];

  const clearFilters = () => {
    setSearchTerm('');
    setParams((existing) => {
      const next = new URLSearchParams(existing);
      next.delete('type');
      next.delete('area');
      return next;
    }, { replace: true });
  };

  return (
    <Box component="section" aria-labelledby="directory-title" aria-busy={loading}>
      <SectionHeader id="directory-title" title="Professional directory" meta={total > 0 ? total : undefined} />

      {total > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, mb: { xs: 3, md: 4 } }}>
          <TextField
            type="search"
            placeholder="Search by name, location, state, or service…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            slotProps={{
              htmlInput: { 'aria-label': 'Search professionals by name, location, state, or service' },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Icon name="search" style={{ fontSize: 18 }} aria-hidden />
                  </InputAdornment>
                ),
              },
            }}
            sx={{
              flex: '1 1 18rem',
              '& .MuiOutlinedInput-root': { minHeight: 44, pl: 1.75 },
            }}
          />
          <FilterSelect
            id="resource-type-filter"
            label="Type"
            value={typeFilter}
            options={TYPE_OPTIONS}
            onChange={(value) => setTypeFilter(value as ResourceTypeFilter)}
          />
          <FilterSelect
            id="resource-area-filter"
            label="Area"
            value={areaFilter}
            options={areaOptions}
            onChange={setAreaFilter}
          />
          <Box component="p" aria-live="polite" sx={srOnly}>
            {`${filtered.length} of ${total} professionals shown`}
          </Box>
        </Box>
      )}

      {loading && (
        <CardGrid component="div" track="lg">
          {[0, 1, 2].map((index) => (
            <Skeleton
              key={index}
              variant="rounded"
              height={260}
              sx={{ borderRadius: (theme) => `${theme.surfaces.shellRadius}px` }}
            />
          ))}
        </CardGrid>
      )}

      {proBono.length > 0 && (
        <Box sx={{ mb: { xs: 4, md: 6 } }}>
          <SectionHeader title="Pro bono" component="h3" meta={proBono.length} dense />
          <Typography variant="body2" color="text.secondary" sx={{ mt: -1, mb: 3 }}>
            Free or reduced-cost services for qualifying businesses
          </Typography>
          <CardGrid track="lg">
            {proBono.map((resource, index) => (
              <ResourceCard key={resource.id} resource={resource} reveal={index} />
            ))}
          </CardGrid>
        </Box>
      )}

      {paid.length > 0 && (
        <Box>
          {proBono.length > 0 && <SectionHeader title="All professionals" component="h3" meta={paid.length} dense />}
          <CardGrid track="lg">
            {paid.map((resource, index) => (
              <ResourceCard key={resource.id} resource={resource} reveal={index} />
            ))}
          </CardGrid>
        </Box>
      )}

      {!loading && total === 0 && (
        <BezelCard>
          <EmptyState
            icon="verified_user"
            title="Vetted listings are on the way"
            description={
              <>
                We list professionals only after checking their credentials.
                <br />
                Until then, start with the references above.
              </>
            }
            action={
              <ArrowButton component={RouterLink} to="/letters">
                Analyze a Letter
              </ArrowButton>
            }
            compact
          />
        </BezelCard>
      )}

      {!loading && total > 0 && filtered.length === 0 && (
        <BezelCard>
          <EmptyState
            icon="search"
            title="No professionals match your search"
            description="Try a different name, area, or type."
            action={
              <Button
                variant="outlined"
                onClick={clearFilters}
                sx={{ minHeight: 44, px: 2.5 }}
              >
                Clear Filters
              </Button>
            }
            compact
          />
        </BezelCard>
      )}
    </Box>
  );
}
