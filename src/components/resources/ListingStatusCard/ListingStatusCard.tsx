import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router-dom';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { TonePill } from '../../ui/TonePill/TonePill';
import type { Tone } from '../../ui/tone';
import { ROUTE_PATHS } from '../../../config/navigation';
import { controlRadius } from '../../../theme/tokens';
import { reconfirmListing, withdrawListing, type MyListing } from '../../../services/directory.service';
import { formatProgramDate } from '../../programs/formatProgramDate';
import { ConfirmActionDialog } from '../../programs/ConfirmActionDialog/ConfirmActionDialog';

export interface ListingStatusCardProps {
  listing: MyListing;
  /** Called after a withdraw or reconfirm succeeds, with a sentence to announce. */
  onChanged: (announcement: string) => void;
}

interface View {
  tone: Tone;
  pill: string;
  title: string;
  body: string;
  note?: string;
  withdraw?: boolean;
  reconfirm?: boolean;
  viewDirectory?: boolean;
}

function view(listing: MyListing): View {
  const name = listing.name;
  const note = listing.review_note ?? undefined;
  switch (listing.status) {
    case 'pending_review':
      return {
        tone: 'warning',
        pill: 'In review',
        title: `${name} is waiting for review`,
        body: `Submitted ${formatProgramDate(listing.submitted_at)}. We check each credential by hand and email you when it is decided. It is not shown in the directory yet.`,
        withdraw: true,
      };
    case 'changes_requested':
      return {
        tone: 'warning',
        pill: 'Changes requested',
        title: `${name} needs a few changes`,
        body: 'Update the form below and submit it again. It goes back to the review queue.',
        note,
        withdraw: true,
      };
    case 'approved':
      if (listing.lapsed) {
        return {
          tone: 'error',
          pill: 'Hidden',
          title: `${name} is hidden until you reconfirm it`,
          body: 'Listings are reconfirmed once a year so the directory stays current. Reconfirm to show it again.',
          reconfirm: true,
          withdraw: true,
        };
      }
      return {
        tone: listing.reconfirm_open ? 'warning' : 'success',
        pill: listing.reconfirm_open ? 'Reconfirm soon' : 'Listed',
        title: `${name} is in the directory`,
        body: `Reconfirm by ${formatProgramDate(listing.reconfirm_by ?? '')} to stay listed.${
          listing.reconfirm_open ? '' : ' Reconfirmation opens 30 days before.'
        } Edits to your description, contact details, location, languages or pricing go live right away. Other edits go back to review.`,
        reconfirm: listing.reconfirm_open,
        withdraw: true,
        viewDirectory: true,
      };
    case 'suspended':
      return {
        tone: 'error',
        pill: 'Suspended',
        title: `${name} is suspended`,
        body: 'It is hidden from the directory. Reply to the email we sent you to sort it out.',
        note,
      };
    case 'rejected':
      return {
        tone: 'error',
        pill: 'Not approved',
        title: `${name} was not approved`,
        body: 'You can apply again below.',
        note,
      };
    case 'withdrawn':
    default:
      return {
        tone: 'neutral',
        pill: 'Withdrawn',
        title: `${name} was withdrawn`,
        body: 'You can apply again below.',
      };
  }
}

/** Where the caller's listing stands, with withdraw and yearly reconfirm. */
export function ListingStatusCard({ listing, onChanged }: ListingStatusCardProps) {
  const [working, setWorking] = useState<'withdraw' | 'reconfirm' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');
  const current = view(listing);

  const run = async (action: 'withdraw' | 'reconfirm') => {
    setWorking(action);
    setMessage('');
    const result = action === 'withdraw' ? await withdrawListing() : await reconfirmListing();
    setWorking(null);
    setConfirming(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    onChanged(
      action === 'reconfirm'
        ? 'Reconfirmed. Your listing stays in the directory for another 12 months.'
        : listing.status === 'approved'
          ? 'Your listing was removed from the directory.'
          : 'Your application was withdrawn.',
    );
  };

  return (
    <BezelCard component="section" aria-labelledby="listing-status-title" sx={{ gap: 1.5 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, flexWrap: 'wrap' }}>
        <Typography id="listing-status-title" variant="h6" component="h2">
          {current.title}
        </Typography>
        <TonePill tone={current.tone} dot>
          {current.pill}
        </TonePill>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: '68ch' }}>
        {current.body}
      </Typography>
      {current.note && (
        <Typography variant="body2" sx={{ maxWidth: '68ch' }}>
          <Box component="span" sx={{ fontWeight: 600 }}>
            Note from the reviewer:
          </Box>{' '}
          {current.note}
        </Typography>
      )}
      {(current.reconfirm || current.withdraw || current.viewDirectory) && (
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mt: 1 }}>
          {current.reconfirm && (
            <Button
              variant="contained"
              onClick={() => void run('reconfirm')}
              disabled={working !== null}
              sx={{ borderRadius: controlRadius, minHeight: 44 }}
            >
              {working === 'reconfirm' ? 'Reconfirming…' : 'Reconfirm for 12 months'}
            </Button>
          )}
          {current.viewDirectory && (
            <Button component={RouterLink} to={ROUTE_PATHS.RESOURCES} variant="outlined" sx={{ borderRadius: controlRadius, minHeight: 44 }}>
              View the directory
            </Button>
          )}
          {current.withdraw && (
            <Button
              variant="outlined"
              onClick={() => setConfirming(true)}
              disabled={working !== null}
              sx={{ borderRadius: controlRadius, minHeight: 44 }}
            >
              {listing.status === 'approved' ? 'Remove my listing' : 'Withdraw application'}
            </Button>
          )}
        </Box>
      )}
      <Typography role="status" aria-live="polite" variant="body2" color="error">
        {message}
      </Typography>
      <ConfirmActionDialog
        open={confirming}
        title={listing.status === 'approved' ? 'Remove your listing?' : 'Withdraw your application?'}
        description={
          listing.status === 'approved'
            ? 'It leaves the directory right away. To be listed again you apply and go through review again.'
            : 'It leaves the review queue. You can apply again any time.'
        }
        confirmLabel={listing.status === 'approved' ? 'Remove' : 'Withdraw'}
        busyLabel={listing.status === 'approved' ? 'Removing…' : 'Withdrawing…'}
        busy={working === 'withdraw'}
        onConfirm={() => void run('withdraw')}
        onCancel={() => setConfirming(false)}
      />
    </BezelCard>
  );
}

export default ListingStatusCard;
