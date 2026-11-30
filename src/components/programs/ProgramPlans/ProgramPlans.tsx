import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router-dom';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import { TonePill } from '../../ui/TonePill/TonePill';
import Icon from '../../ui/Icon';
import { PROGRAM_PLANS, PROGRAM_TERM_MONTHS, type ProgramTrack } from '../../../config/tierConfig';
import { ROUTE_PATHS } from '../../../config/navigation';

export interface ProgramPlansProps {
  /** Heading level for the section title; plan names sit one level below. */
  headingLevel?: 'h2' | 'h3';
  /** Hide the apply buttons (the Programs page has its own forms). */
  showActions?: boolean;
  /** Section title. */
  title?: string;
}

const TRACKS: readonly ProgramTrack[] = ['educator', 'organization'];
const TITLE_ID = 'program-plans-title';

/**
 * The two free plans, side by side. Used on Pricing and on the Programs page.
 * States what is included and how eligibility is checked; no compliance claims.
 */
export function ProgramPlans({ headingLevel = 'h2', showActions = true, title = 'Free for education and nonprofits' }: ProgramPlansProps) {
  const planHeading = headingLevel === 'h2' ? 'h3' : 'h4';

  return (
    <Box component="section" aria-labelledby={TITLE_ID} sx={{ mb: { xs: 6, md: 10 } }}>
      <Box sx={{ mb: 3, maxWidth: '68ch' }}>
        <Typography id={TITLE_ID} variant="h4" component={headingLevel} sx={{ letterSpacing: '-0.01em', mb: 1 }}>
          {title}
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Teachers, students, schools and nonprofits get Monitor at no cost. Each plan lasts {PROGRAM_TERM_MONTHS} months
          and renews when you confirm you are still eligible.
        </Typography>
      </Box>

      <Box
        component="ul"
        sx={{
          listStyle: 'none',
          m: 0,
          p: 0,
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' },
        }}
      >
        {TRACKS.map((track, index) => {
          const plan = PROGRAM_PLANS[track];
          const nameId = `program-${track}-name`;
          return (
            <Box component="li" key={track} sx={{ display: 'flex', minWidth: 0 }}>
              <BezelCard component="article" aria-labelledby={nameId} reveal={index} sx={{ gap: 2.5 }} style={{ width: '100%' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                  <Typography id={nameId} variant="h5" component={planHeading} sx={{ fontWeight: 700 }}>
                    {plan.name}
                  </Typography>
                  <TonePill tone="success" dot>
                    $0 for {PROGRAM_TERM_MONTHS} months
                  </TonePill>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  {plan.audience}
                </Typography>
                <Box
                  component="ul"
                  sx={{
                    listStyle: 'none',
                    m: 0,
                    p: 0,
                    pt: 2.5,
                    flexGrow: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.5,
                    borderTop: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  {plan.features.map((feature) => (
                    <Box component="li" key={feature} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                      <Box aria-hidden="true" sx={{ color: 'success.main', display: 'flex', mt: '1px', fontSize: '1.125rem' }}>
                        <Icon name="check_circle" />
                      </Box>
                      <Typography variant="body2">{feature}</Typography>
                    </Box>
                  ))}
                </Box>
                <Typography variant="body2" color="text.secondary">
                  {plan.verification}
                </Typography>
                {showActions && (
                  <Box>
                    <ArrowButton
                      component={RouterLink}
                      to={`${ROUTE_PATHS.PROGRAMS}?track=${track}`}
                      variant="outlined"
                      size="large"
                      fullWidth
                      aria-label={`Apply for the ${plan.name} plan`}
                    >
                      Apply
                    </ArrowButton>
                  </Box>
                )}
              </BezelCard>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

export default ProgramPlans;
