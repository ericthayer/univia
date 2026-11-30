import { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { BezelCard } from '../components/ui/BezelCard/BezelCard';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { TonePill } from '../components/ui/TonePill/TonePill';
import { ArrowButton } from '../components/ui/ArrowButton/ArrowButton';
import { AdventClaimForm } from '../components/programs/AdventClaimForm/AdventClaimForm';
import { formatProgramDate } from '../components/programs/formatProgramDate';
import { ADVENT_CAMPAIGN, PROGRAM_PLANS } from '../config/tierConfig';
import { ROUTE_PATHS } from '../config/navigation';
import { getCampaignStatus, getProgramStatus, type CampaignStatus, type ProgramStatus } from '../services/programs.service';
import { clearReturnTo, setReturnTo } from '../utils/returnTo';
import { controlRadius } from '../theme/tokens';

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; campaign: CampaignStatus | null; program: ProgramStatus | null };

const plan = PROGRAM_PLANS.advent;

/** Claim page for the Advent 2026 design calendar prize: 12 months of Monitor. */
export default function AdventClaim() {
  const { isRegistered, loading: authLoading, refreshProfile } = useAuth();
  const [params] = useSearchParams();
  const location = useLocation();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [claimedUntil, setClaimedUntil] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [campaign, program] = await Promise.all([
      getCampaignStatus(ADVENT_CAMPAIGN),
      isRegistered ? getProgramStatus() : Promise.resolve(null),
    ]);
    if (!campaign.ok) return setLoad({ status: 'error', message: campaign.message });
    if (program && !program.ok) return setLoad({ status: 'error', message: program.message });
    setLoad({ status: 'ready', campaign: campaign.value, program: program?.ok ? program.value : null });
  }, [isRegistered]);

  useEffect(() => {
    if (!authLoading) void refresh();
  }, [authLoading, refresh]);

  // Signed in and back on this page: the stored destination has done its job.
  useEffect(() => {
    if (!authLoading && isRegistered) clearReturnTo();
  }, [authLoading, isRegistered]);

  const handleClaimed = (expiresAt: string) => {
    setClaimedUntil(expiresAt);
    void refreshProfile();
  };

  const header = (
    <PageHeader
      eyebrow="Advent 2026"
      title="Your free year of Univia"
      titleComponent="h1"
      description="Finished the advent design calendar? Claim 12 months of Monitor: weekly accessibility scans of your site, email alerts and a fix tracker. Automated checks find some accessibility issues, not all of them, and are not a legal or compliance determination."
    />
  );

  if (authLoading || load.status === 'loading') {
    return (
      <PageCanvas>
        {header}
        <Box role="status" sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress aria-label="Loading the offer" />
        </Box>
      </PageCanvas>
    );
  }

  if (load.status === 'error') {
    return (
      <PageCanvas>
        {header}
        <BezelCard sx={{ gap: 2, maxWidth: 720 }}>
          <Typography variant="body1" role="alert">
            {load.message}
          </Typography>
          <Box>
            <Button variant="outlined" onClick={() => void refresh()} sx={{ borderRadius: controlRadius }}>
              Retry
            </Button>
          </Box>
        </BezelCard>
      </PageCanvas>
    );
  }

  const { campaign, program } = load;
  const membership = program?.membership?.track === 'advent' ? program.membership : null;
  const activeUntil = claimedUntil ?? membership?.expires_at ?? null;

  let card: { title: string; pill?: { tone: 'success' | 'neutral'; label: string }; body: string; content?: React.ReactNode };

  if (activeUntil) {
    card = {
      title: claimedUntil ? 'Your free year is claimed' : 'Your free year is active',
      pill: { tone: 'success', label: 'Active' },
      body: `Monitor for 1 site until ${formatProgramDate(activeUntil)}. After that the account moves to the Free plan, and your sites and history are kept.`,
      content: (
        <Box>
          <Button component={RouterLink} to={ROUTE_PATHS.MONITOR} variant="contained" sx={{ borderRadius: controlRadius, minHeight: 44 }}>
            Add your site in Monitor
          </Button>
        </Box>
      ),
    };
  } else if (!campaign || !campaign.open || campaign.remaining <= 0) {
    card = {
      title: !campaign ? 'This offer isn’t available yet' : campaign.remaining <= 0 ? 'All free years are claimed' : 'Claims are closed',
      pill: { tone: 'neutral', label: 'Closed' },
      body: campaign?.open === false && new Date(campaign.ends_at) < new Date()
        ? `Claims ended ${formatProgramDate(campaign.ends_at)}. You can still run free audits with a Univia account.`
        : 'You can still run free audits with a Univia account.',
    };
  } else if (!isRegistered) {
    const here = `${location.pathname}${location.search}`;
    card = {
      title: 'Create an account to claim it',
      body: 'The free year is added to a Univia account. Create one or sign in, and you’ll come back here to enter your code.',
      content: (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
          <ArrowButton component={RouterLink} to={ROUTE_PATHS.SIGN_UP} size="large" onClick={() => setReturnTo(here)}>
            Create a free account
          </ArrowButton>
          <ArrowButton component={RouterLink} to={ROUTE_PATHS.SIGN_IN} variant="outlined" size="large" onClick={() => setReturnTo(here)}>
            Sign in
          </ArrowButton>
        </Box>
      ),
    };
  } else {
    card = {
      title: 'Enter your prize code',
      body: `${plan.verification} Claims are open until ${formatProgramDate(campaign.ends_at)}.`,
      content: <AdventClaimForm campaign={ADVENT_CAMPAIGN} initialCode={params.get('code') ?? ''} onClaimed={handleClaimed} />,
    };
  }

  return (
    <PageCanvas>
      {header}
      <Box sx={{ display: 'grid', gap: 3, maxWidth: 720 }}>
        <BezelCard component="section" aria-labelledby="advent-claim-title" sx={{ gap: 2 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, flexWrap: 'wrap' }}>
            <Typography id="advent-claim-title" variant="h6" component="h2">
              {card.title}
            </Typography>
            {card.pill && (
              <TonePill tone={card.pill.tone} dot>
                {card.pill.label}
              </TonePill>
            )}
          </Box>
          <Typography variant="body2" color="text.secondary" role={claimedUntil ? 'status' : undefined} sx={{ maxWidth: '68ch' }}>
            {card.body}
          </Typography>
          {card.content}
        </BezelCard>

        <BezelCard component="section" aria-labelledby="advent-includes-title" sx={{ gap: 1.5 }}>
          <Typography id="advent-includes-title" variant="h6" component="h2">
            What’s included
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 0.75 }}>
            {plan.features.map((feature) => (
              <Typography key={feature} component="li" variant="body2">
                {feature}
              </Typography>
            ))}
          </Box>
          <Typography variant="body2" color="text.secondary">
            Univia is in public beta. No payment details are needed, now or when the year ends.
          </Typography>
        </BezelCard>
      </Box>
    </PageCanvas>
  );
}
