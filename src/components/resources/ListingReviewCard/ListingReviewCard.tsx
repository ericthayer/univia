import { useId, useRef, useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Link from '@mui/material/Link';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { TonePill } from '../../ui/TonePill/TonePill';
import type { Tone } from '../../ui/tone';
import { monitorFieldSx } from '../../monitor/monitorFieldSx';
import { srOnly } from '../../ui/srOnly';
import { controlRadius } from '../../../theme/tokens';
import { CREDENTIAL_LABELS, LISTING_CATEGORIES, US_STATES, credentialLookupUrl, serviceLabel } from '../../../config/directoryConfig';
import { decideListing, suspendListing, type AdminListing, type DirectoryResult, type ListingStatus } from '../../../services/directory.service';
import { formatProgramDate } from '../../programs/formatProgramDate';
import { ConfirmActionDialog } from '../../programs/ConfirmActionDialog/ConfirmActionDialog';

export interface ListingReviewCardProps {
  listing: AdminListing;
  onChanged: () => void;
}

const STATUS: Record<ListingStatus, { label: string; tone: Tone }> = {
  pending_review: { label: 'Needs review', tone: 'warning' },
  changes_requested: { label: 'Changes requested', tone: 'info' },
  approved: { label: 'Live', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'error' },
  suspended: { label: 'Suspended', tone: 'error' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};

type Confirm = 'reject' | 'suspend' | null;

/** One listing in the admin queue: what was submitted, credential checks, and the decision. */
export function ListingReviewCard({ listing, onChanged }: ListingReviewCardProps) {
  const id = useId();
  const [note, setNote] = useState('');
  const [verified, setVerified] = useState<number[]>(() =>
    listing.credentials.flatMap((credential, index) => (credential.verified_at ? [index] : [])),
  );
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [noteError, setNoteError] = useState('');
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const status = STATUS[listing.status];
  const deciding = listing.status === 'pending_review' || listing.status === 'suspended';

  // Asking for changes, rejecting and suspending all need a note the owner can act on.
  const requireNote = (): boolean => {
    if (note.trim()) return true;
    setNoteError(listing.status === 'approved' ? 'Add the reason for suspending.' : 'Add a note for the applicant.');
    noteRef.current?.focus();
    return false;
  };

  const run = async (action: () => Promise<DirectoryResult<unknown>>) => {
    setWorking(true);
    setMessage('');
    const result = await action();
    setWorking(false);
    setConfirm(null);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    onChanged();
  };

  const area = [listing.remote ? 'Remote (US)' : null, listing.service_states.join(', ') || null].filter(Boolean).join(' · ');
  const facts: Array<{ label: string; value: ReactNode }> = [
    { label: 'Account', value: `${listing.account_name ?? 'Unnamed'} · ${listing.account_email}` },
    ...(listing.organization ? [{ label: 'Firm', value: listing.organization }] : []),
    {
      label: 'Website',
      value: (
        <Link href={listing.website} target="_blank" rel="noopener noreferrer">
          {listing.website}
        </Link>
      ),
    },
    ...(listing.contact_email ? [{ label: 'Public email', value: listing.contact_email }] : []),
    ...(listing.phone ? [{ label: 'Phone', value: listing.phone }] : []),
    ...(listing.location ? [{ label: 'Location', value: listing.location }] : []),
    { label: 'Serves', value: area },
    { label: 'Services', value: listing.services.map(serviceLabel).join(', ') },
    ...(listing.languages.length ? [{ label: 'Languages', value: listing.languages.join(', ') }] : []),
    ...(listing.pricing_note ? [{ label: 'Pricing', value: listing.pricing_note }] : []),
    ...(listing.pro_bono ? [{ label: 'Pro bono', value: 'Yes' }] : []),
    { label: 'Terms', value: `Accepted ${formatProgramDate(listing.attested_at)} (version ${listing.attestation_version})` },
    { label: 'Submitted', value: formatProgramDate(listing.submitted_at) },
    ...(listing.reconfirm_by && listing.status === 'approved' ? [{ label: 'Reconfirm by', value: formatProgramDate(listing.reconfirm_by) }] : []),
    ...(listing.review_note ? [{ label: 'Last note', value: listing.review_note }] : []),
  ];

  return (
    <BezelCard component="article" aria-labelledby={`${id}-title`} sx={{ gap: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, flexWrap: 'wrap' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography id={`${id}-title`} variant="h6" component="h2" sx={{ overflowWrap: 'anywhere' }}>
            {listing.name}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {LISTING_CATEGORIES[listing.category]?.label ?? listing.category}
          </Typography>
        </Box>
        <TonePill tone={status.tone} dot>
          {status.label}
        </TonePill>
      </Box>

      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', borderLeft: '2px solid', borderColor: 'divider', pl: 1.5 }}>
        {listing.description}
      </Typography>

      <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'max-content minmax(0, 1fr)' }, columnGap: 2, rowGap: 0.75 }}>
        {facts.map(({ label, value }) => (
          <Box key={label} sx={{ display: 'contents' }}>
            <Typography component="dt" variant="body2" color="text.secondary">
              {label}
            </Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: 'anywhere', mb: { xs: 1, sm: 0 } }}>
              {value}
            </Typography>
          </Box>
        ))}
      </Box>

      <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0, display: 'grid', gap: 1 }}>
        <Typography component="legend" variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
          Credentials {deciding ? '(tick each one you checked)' : ''}
        </Typography>
        {listing.credentials.map((credential, index) => {
          const lookup = credentialLookupUrl(credential.kind, credential.jurisdiction);
          const detail = [
            CREDENTIAL_LABELS[credential.kind],
            credential.jurisdiction ? US_STATES[credential.jurisdiction] ?? credential.jurisdiction : null,
            credential.identifier,
          ].filter(Boolean).join(' · ');
          return (
            <Box key={`${credential.kind}-${index}`} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.5 }}>
              {deciding ? (
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={verified.includes(index)}
                      onChange={(event) =>
                        setVerified((current) => (event.target.checked ? [...current, index] : current.filter((item) => item !== index)))
                      }
                      disabled={working}
                    />
                  }
                  label={detail}
                  sx={{ overflowWrap: 'anywhere' }}
                />
              ) : (
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                  {detail}
                  {credential.verified_at ? ` (checked ${formatProgramDate(credential.verified_at)})` : ' (not checked)'}
                </Typography>
              )}
              {credential.url && (
                <Link href={credential.url} target="_blank" rel="noopener noreferrer" variant="body2">
                  Open link<Box component="span" sx={srOnly}> for credential {index + 1} (opens in a new tab)</Box>
                </Link>
              )}
              {deciding && lookup && (
                <Link href={lookup} target="_blank" rel="noopener noreferrer" variant="body2">
                  {credential.kind === 'bar' ? 'Find the state bar search' : 'IAAP website'}
                  <Box component="span" sx={srOnly}> (opens in a new tab)</Box>
                </Link>
              )}
            </Box>
          );
        })}
      </Box>

      {(deciding || listing.status === 'approved') && (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <TextField
            id={`${id}-note`}
            label={deciding ? 'Note to the applicant (required to ask for changes or reject)' : 'Reason for suspending (shown to the owner)'}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              if (noteError) setNoteError('');
            }}
            inputRef={noteRef}
            error={Boolean(noteError)}
            helperText={noteError || undefined}
            size="small"
            multiline
            minRows={2}
            disabled={working}
            slotProps={{ htmlInput: { maxLength: 500 } }}
            sx={monitorFieldSx}
          />
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            {deciding ? (
              <>
                <Button variant="contained" disabled={working} onClick={() => void run(() => decideListing(listing.id, 'approve', verified, note, listing.credentials))} sx={{ borderRadius: controlRadius, minHeight: 44 }}>
                  {listing.status === 'suspended' ? 'Reinstate' : 'Approve'}
                </Button>
                {listing.status === 'pending_review' && (
                  <>
                    <Button variant="outlined" disabled={working} onClick={() => {
                        if (requireNote()) void run(() => decideListing(listing.id, 'request_changes', [], note));
                      }} sx={{ borderRadius: controlRadius, minHeight: 44 }}>
                      Request changes
                    </Button>
                    <Button variant="outlined" color="error" disabled={working} onClick={() => {
                        if (requireNote()) setConfirm('reject');
                      }} sx={{ borderRadius: controlRadius, minHeight: 44 }}>
                      Reject
                    </Button>
                  </>
                )}
              </>
            ) : (
              <Button variant="outlined" color="error" disabled={working} onClick={() => {
                  if (requireNote()) setConfirm('suspend');
                }} sx={{ borderRadius: controlRadius, minHeight: 44 }}>
                Suspend listing
              </Button>
            )}
          </Box>
        </Box>
      )}

      <Typography role="status" aria-live="polite" variant="body2" color="text.secondary">
        {message}
      </Typography>

      <ConfirmActionDialog
        open={confirm !== null}
        title={confirm === 'suspend' ? `Suspend ${listing.name}?` : `Reject ${listing.name}?`}
        description={
          confirm === 'suspend'
            ? 'It leaves the directory now and the owner gets an email with your note. You can reinstate it later.'
            : 'The applicant gets an email with your note. They can apply again.'
        }
        confirmLabel={confirm === 'suspend' ? 'Suspend' : 'Reject'}
        busyLabel={confirm === 'suspend' ? 'Suspending…' : 'Rejecting…'}
        busy={working}
        onConfirm={() => void run(() => (confirm === 'suspend' ? suspendListing(listing.id, note) : decideListing(listing.id, 'reject', [], note)))}
        onCancel={() => setConfirm(null)}
      />
    </BezelCard>
  );
}

export default ListingReviewCard;
