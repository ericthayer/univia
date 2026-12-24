import { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import ToggleButton from '@mui/material/ToggleButton';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { BezelCard } from '../components/ui/BezelCard/BezelCard';
import { publicSectionGap } from '../theme/tokens';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { SectionHeader } from '../components/ui/SectionHeader/SectionHeader';
import { SegmentedToggleGroup } from '../components/ui/SegmentedToggleGroup/SegmentedToggleGroup';
import { ArrowButton } from '../components/ui/ArrowButton/ArrowButton';
import { ProgramPlans } from '../components/programs/ProgramPlans/ProgramPlans';
import { ProgramStatusCard } from '../components/programs/ProgramStatusCard/ProgramStatusCard';
import { EducatorApplicationForm } from '../components/programs/EducatorApplicationForm/EducatorApplicationForm';
import { OrganizationApplicationForm } from '../components/programs/OrganizationApplicationForm/OrganizationApplicationForm';
import { PROGRAM_PLANS, type ProgramTrack } from '../config/tierConfig';
import { ROUTE_PATHS } from '../config/navigation';
import { getProgramStatus, type ProgramStatus } from '../services/programs.service';
import { controlRadius } from '../theme/tokens';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; value: ProgramStatus };

const parseTrack = (value: string | null): ProgramTrack => (value === 'organization' ? 'organization' : 'educator');

/**
 * Free Education and Nonprofit & School plans: what they include, the
 * caller's status, and the application forms. Eligibility is decided
 * server-side (20261129200000_free_programs).
 */
export default function Programs() {
  const { isRegistered, loading: authLoading, profile, refreshProfile } = useAuth();
  const [params, setParams] = useSearchParams();
  const track = parseTrack(params.get('track'));
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    const result = await getProgramStatus();
    setLoad(result.ok ? { status: 'ready', value: result.value } : { status: 'error', message: result.message });
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isRegistered) {
      setLoad({ status: 'ready', value: { membership: null, application: null, last_closed: null } });
      return;
    }
    void refresh();
  }, [authLoading, isRegistered, refresh]);

  const selectTrack = (next: ProgramTrack | null) => {
    if (!next) return;
    setParams((current) => {
      const updated = new URLSearchParams(current);
      updated.set('track', next);
      return updated;
    }, { replace: true });
  };

  const handleSubmitted = (message: string) => {
    setNotice(message);
    void refresh();
    void refreshProfile();
  };

  const header = (
    <PageHeader
      eyebrow="Free plans"
      title="Education and nonprofit plans"
      titleComponent="h1"
      description="Monitor at no cost for teachers, students, schools and nonprofits, renewed every 12 months. Automated checks find some accessibility issues, not all of them, and are not a legal or compliance determination."
    />
  );

  if (authLoading || load.status === 'loading') {
    return (
      <PageCanvas>
        {header}
        <Box role="status" sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress aria-label="Loading your plan status" />
        </Box>
      </PageCanvas>
    );
  }

  if (!isRegistered) {
    return (
      <PageCanvas publicPage>
        {header}
        <Box sx={{ mb: publicSectionGap }}>
          <ProgramPlans showActions={false} title="Choose the plan that fits" />
        </Box>
        <BezelCard component="section" aria-labelledby="programs-signin-title" sx={{ gap: 2, maxWidth: 720 }}>
          <Typography id="programs-signin-title" variant="h6" component="h2">
            Sign in to apply
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Applications are tied to a Univia account. Create a free account, then come back here to apply.
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
            <ArrowButton component={RouterLink} to={ROUTE_PATHS.SIGN_UP} size="large">
              Create a free account
            </ArrowButton>
            <ArrowButton component={RouterLink} to={ROUTE_PATHS.SIGN_IN} variant="outlined" size="large">
              Sign in
            </ArrowButton>
          </Box>
        </BezelCard>
      </PageCanvas>
    );
  }

  if (load.status === 'error') {
    return (
      <PageCanvas>
        {header}
        <BezelCard sx={{ gap: 2, maxWidth: 720 }}>
          <Typography variant="body1">{load.message}</Typography>
          <Box>
            <Button variant="outlined" onClick={() => void refresh()} sx={{ borderRadius: controlRadius }}>
              Retry
            </Button>
          </Box>
        </BezelCard>
      </PageCanvas>
    );
  }

  const status = load.value;
  const pendingReview = status.application?.status === 'pending_review';
  // A claimed advent year cannot be renewed; in its last 30 days the member may apply for either plan.
  const adventMember = status.membership?.track === 'advent';
  const activeLocked = Boolean(status.membership && !status.membership.renewal_open);
  const canApply = !pendingReview && !activeLocked;
  const renewing = Boolean(status.membership?.renewal_open) && !adventMember;
  // A renewal stays on the member's track; an unconfirmed email request stays on Education.
  const lockedTrack: ProgramTrack | null = renewing
    ? status.membership!.track
    : status.application?.status === 'awaiting_email'
      ? 'educator'
      : null;
  const formTrack = lockedTrack ?? track;

  return (
    <PageCanvas>
      {header}
      <Box sx={{ display: 'grid', gap: 3, maxWidth: 880, mb: { xs: 6, md: 10 } }}>
        <Typography role="status" aria-live="polite" variant="body2" sx={{ minHeight: notice ? undefined : 0 }}>
          {notice}
        </Typography>

        <ProgramStatusCard status={status} onChanged={() => { setNotice(''); void refresh(); }} />

        {canApply && (
          <BezelCard component="section" aria-labelledby="program-apply-title">
            <SectionHeader id="program-apply-title" title={renewing ? 'Renew your plan' : 'Apply'} dense />
            {!lockedTrack && (
              <SegmentedToggleGroup
                exclusive
                value={formTrack}
                onChange={(_event, next: ProgramTrack | null) => selectTrack(next)}
                aria-label="Plan to apply for"
                sx={{ mb: 2.5, alignSelf: 'flex-start', flexWrap: 'wrap' }}
              >
                <ToggleButton value="educator">{PROGRAM_PLANS.educator.name}</ToggleButton>
                <ToggleButton value="organization">{PROGRAM_PLANS.organization.name}</ToggleButton>
              </SegmentedToggleGroup>
            )}
            <Typography variant="body2" sx={{ mb: 2.5, fontWeight: 600 }}>
              {PROGRAM_PLANS[formTrack].audience}
            </Typography>
            {formTrack === 'educator' ? (
              <EducatorApplicationForm
                submitLabel={renewing ? 'Send renewal email' : 'Send confirmation email'}
                onSubmitted={() => handleSubmitted('Confirmation email sent. Open the link in it to finish.')}
              />
            ) : (
              <OrganizationApplicationForm
                accountEmail={profile?.email}
                submitLabel={renewing ? 'Submit renewal' : 'Submit application'}
                onSubmitted={() => handleSubmitted('Application submitted. We will email you when it is reviewed.')}
              />
            )}
          </BezelCard>
        )}

        <ProgramPlans showActions={false} title="What each plan includes" />
      </Box>
    </PageCanvas>
  );
}
