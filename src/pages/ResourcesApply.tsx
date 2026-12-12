import { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { BezelCard } from '../components/ui/BezelCard/BezelCard';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { SectionHeader } from '../components/ui/SectionHeader/SectionHeader';
import { ArrowButton } from '../components/ui/ArrowButton/ArrowButton';
import { ListingStatusCard } from '../components/resources/ListingStatusCard/ListingStatusCard';
import { ListingApplicationForm } from '../components/resources/ListingApplicationForm/ListingApplicationForm';
import { draftFromListing, emptyDraft } from '../components/resources/listingForm';
import { ROUTE_PATHS } from '../config/navigation';
import { getMyListing, type ListingStatus, type MyListing } from '../services/directory.service';
import { controlRadius } from '../theme/tokens';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; listing: MyListing | null };

const EDITABLE: ListingStatus[] = ['pending_review', 'changes_requested', 'approved'];

const SUBMITTED: Record<ListingStatus, string> = {
  pending_review: 'Submitted for review. We will email you when it is decided.',
  approved: 'Saved. Your listing is updated.',
  changes_requested: 'Saved.',
  rejected: 'Saved.',
  suspended: 'Saved.',
  withdrawn: 'Saved.',
};

/**
 * Professionals apply to the directory and manage their listing here.
 * Review rules live server-side (20261212190000_professional_directory).
 */
export default function ResourcesApply() {
  const { isRegistered, loading: authLoading } = useAuth();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    const result = await getMyListing();
    setLoad(result.ok ? { status: 'ready', listing: result.value } : { status: 'error', message: result.message });
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isRegistered) {
      setLoad({ status: 'ready', listing: null });
      return;
    }
    void refresh();
  }, [authLoading, isRegistered, refresh]);

  const header = (
    <PageHeader
      eyebrow="Directory"
      title="List your practice"
      titleComponent="h1"
      description="ADA defense attorneys, accessibility auditors, remediation developers and consultants can apply to the Univia directory. Listings are free. We check every credential before a listing is shown."
    />
  );

  if (authLoading || load.status === 'loading') {
    return (
      <PageCanvas>
        {header}
        <Box role="status" sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress aria-label="Loading your listing" />
        </Box>
      </PageCanvas>
    );
  }

  if (!isRegistered) {
    return (
      <PageCanvas>
        {header}
        <BezelCard component="section" aria-labelledby="apply-signin-title" sx={{ gap: 2, maxWidth: 720 }}>
          <Typography id="apply-signin-title" variant="h6" component="h2">
            Sign in to apply
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Listings are tied to a Univia account so you can update them later. Create a free account, then come back here.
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

  const { listing } = load;
  const editing = Boolean(listing && EDITABLE.includes(listing.status));
  const canSubmit = listing?.status !== 'suspended';
  const formKey = listing ? `${listing.id}-${listing.updated_at}` : 'new';

  return (
    <PageCanvas>
      {header}
      <Box sx={{ display: 'grid', gap: 3, maxWidth: 880 }}>
        <Typography role="status" aria-live="polite" variant="body2" sx={{ minHeight: notice ? undefined : 0 }}>
          {notice}
        </Typography>

        {listing && <ListingStatusCard listing={listing} onChanged={() => { setNotice(''); void refresh(); }} />}

        {canSubmit && (
          <BezelCard component="section" aria-labelledby="listing-form-title">
            <SectionHeader id="listing-form-title" title={editing ? 'Update your listing' : 'Apply'} dense />
            <ListingApplicationForm
              key={formKey}
              initial={listing ? draftFromListing(listing) : emptyDraft()}
              submitLabel={editing ? 'Save changes' : 'Submit for review'}
              onSubmitted={(status) => {
                setNotice(SUBMITTED[status]);
                void refresh();
              }}
            />
          </BezelCard>
        )}
      </Box>
    </PageCanvas>
  );
}
