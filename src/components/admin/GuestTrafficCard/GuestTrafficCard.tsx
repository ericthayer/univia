import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { SectionHeader } from '../../ui/SectionHeader/SectionHeader';
import { GuestTrafficSummary } from '../../../utils/guestTraffic';

export interface GuestTrafficCardProps {
  summary: GuestTrafficSummary | null;
  days: number;
  loading?: boolean;
  error?: string | null;
  reveal?: number;
}

const TITLE_ID = 'guest-traffic-title';
const SKELETON_ROWS = ['a', 'b', 'c'];

function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
}

/**
 * Guests (anonymous sessions) by likely source, so bots and test runs are not
 * read as people. Bars are neutral like Plan mix: the label carries meaning.
 */
export function GuestTrafficCard({ summary, days, loading = false, error = null, reveal }: GuestTrafficCardProps) {
  return (
    <BezelCard component="section" aria-labelledby={TITLE_ID} reveal={reveal} sx={{ mb: { xs: 4, md: 6 } }}>
      <SectionHeader
        id={TITLE_ID}
        title="Guest traffic"
        meta={summary && !loading ? `Last ${days} days · ${plural(summary.totalGuests, 'guest', 'guests')}` : `Last ${days} days`}
        dense
      />

      {error ? (
        <Alert severity="error">{error}</Alert>
      ) : loading || !summary ? (
        <Box aria-busy="true" aria-label="Loading guest traffic" sx={{ display: 'grid', gap: 2.5 }}>
          {SKELETON_ROWS.map((key) => (
            <Skeleton key={key} variant="rounded" height={36} />
          ))}
        </Box>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3, fontVariantNumeric: 'tabular-nums' }}>
            <Box component="strong" sx={{ color: 'text.primary' }}>
              {plural(summary.likelyPeople, 'likely person', 'likely people')}
            </Box>
            {' · '}
            {plural(summary.totalActive, 'guest saved an audit or letter', 'guests saved an audit or letter')}
          </Typography>

          <Box
            component="ul"
            sx={{
              listStyle: 'none',
              m: 0,
              p: 0,
              display: 'grid',
              gap: 2.5,
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 16rem), 1fr))',
              columnGap: 4,
            }}
          >
            {summary.segments.map((segment) => (
              <Box component="li" key={segment.segment} sx={{ minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2, mb: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {segment.label}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                  >
                    {segment.guests.toLocaleString('en-US')}
                  </Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  value={segment.share}
                  aria-label={`${segment.label}: ${segment.share}% of guests`}
                  sx={{
                    height: 6,
                    borderRadius: 999,
                    bgcolor: 'action.hover',
                    '& .MuiLinearProgress-bar': { borderRadius: 999, bgcolor: 'text.primary' },
                  }}
                />
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', mt: 0.75, fontVariantNumeric: 'tabular-nums' }}
                >
                  {segment.share}% · {segment.active} saved work
                </Typography>
              </Box>
            ))}
          </Box>

          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 3, mb: 0 }}>
            Sorted by each guest&apos;s browser and IP. Since Dec 12, 2026 a guest is created only when a visitor runs an
            audit or analyzes a letter; before that, every page view created one.
          </Typography>
        </>
      )}
    </BezelCard>
  );
}

export default GuestTrafficCard;
