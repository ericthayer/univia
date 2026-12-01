import { useId, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { TonePill } from '../../ui/TonePill/TonePill';
import type { Tone } from '../../ui/tone';
import { monitorFieldSx } from '../../monitor/monitorFieldSx';
import { PROGRAM_PLANS } from '../../../config/tierConfig';
import { controlRadius } from '../../../theme/tokens';
import {
  decideProgramApplication,
  formatEin,
  revokeProgramMembership,
  type AdminApplication,
  type ApplicationStatus,
} from '../../../services/programs.service';
import { formatProgramDate } from '../formatProgramDate';
import { ConfirmActionDialog } from '../ConfirmActionDialog/ConfirmActionDialog';

export interface ProgramReviewCardProps {
  application: AdminApplication;
  onChanged: () => void;
}

export const IRS_TEOS_URL = 'https://apps.irs.gov/app/eos/';
export const NCES_SCHOOL_SEARCH_URL = 'https://nces.ed.gov/ccd/schoolsearch/';

const STATUS: Record<ApplicationStatus, { label: string; tone: Tone }> = {
  awaiting_email: { label: 'Awaiting email', tone: 'info' },
  pending_review: { label: 'Needs review', tone: 'warning' },
  approved: { label: 'Active', tone: 'success' },
  declined: { label: 'Declined', tone: 'error' },
  expired: { label: 'Expired', tone: 'neutral' },
  revoked: { label: 'Revoked', tone: 'error' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
  superseded: { label: 'Renewed', tone: 'neutral' },
};

function websiteHref(website: string): string {
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

/** One application in the admin queue, with the checks and the decision. */
export function ProgramReviewCard({ application: app, onChanged }: ProgramReviewCardProps) {
  const noteId = useId();
  const [note, setNote] = useState('');
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [confirm, setConfirm] = useState<'decline' | 'end' | null>(null);
  const status = STATUS[app.status];
  const plan = PROGRAM_PLANS[app.track];
  const ein = formatEin(app.ein);
  const checkedEmail = app.school_email ?? app.account_email;

  const run = async (action: () => Promise<{ ok: boolean; message?: string }>) => {
    setWorking(true);
    setMessage('');
    const result = await action();
    setWorking(false);
    setConfirm(null);
    if (!result.ok) {
      setMessage(result.message ?? 'Something went wrong.');
      return;
    }
    onChanged();
  };

  const copyEin = async () => {
    try {
      await navigator.clipboard.writeText(ein);
      setMessage('EIN copied.');
    } catch {
      setMessage('Copy failed. Select the EIN and copy it.');
    }
  };

  const facts: Array<{ label: string; value: React.ReactNode }> = [
    { label: 'Applicant', value: `${app.account_name ?? 'Unnamed'} · ${app.account_email}` },
    { label: 'Role', value: app.applicant_role },
    ...(app.school_email
      ? [{ label: 'School email', value: `${app.school_email}${app.email_verified_at ? ' (confirmed)' : ''}` }]
      : []),
    ...(app.website
      ? [{
          label: 'Website',
          value: (
            <Link href={websiteHref(app.website)} target="_blank" rel="noopener noreferrer">
              {app.website}
            </Link>
          ),
        }]
      : []),
    ...(ein ? [{ label: 'EIN', value: ein }] : []),
    { label: 'Submitted', value: formatProgramDate(app.created_at) },
    ...(app.expires_at && app.status === 'approved' ? [{ label: 'Ends', value: formatProgramDate(app.expires_at) }] : []),
    ...(app.decision_note ? [{ label: 'Decision note', value: app.decision_note }] : []),
  ];

  return (
    <BezelCard component="article" aria-labelledby={`${noteId}-title`} sx={{ gap: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, flexWrap: 'wrap' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography id={`${noteId}-title`} variant="h6" component="h2" sx={{ overflowWrap: 'anywhere' }}>
            {app.org_name}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {plan.name}
            {app.org_type ? ` · ${app.org_type === 'nonprofit' ? 'Nonprofit' : 'School, district or library'}` : ''}
          </Typography>
        </Box>
        <TonePill tone={status.tone} dot>
          {status.label}
        </TonePill>
      </Box>

      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
        <TonePill tone={app.academic_domain ? 'success' : 'neutral'} variant="outline">
          {app.academic_domain ? 'School domain' : 'Not a school domain'}
        </TonePill>
        {app.website && (
          <TonePill tone={app.domain_matches_website ? 'success' : 'warning'} variant="outline">
            {app.domain_matches_website ? `${checkedEmail.split('@')[1]} matches website` : `${checkedEmail.split('@')[1]} does not match website`}
          </TonePill>
        )}
      </Box>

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

      {app.note && (
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', borderLeft: '2px solid', borderColor: 'divider', pl: 1.5 }}>
          {app.note}
        </Typography>
      )}

      {app.status === 'pending_review' && (
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          {ein && (
            <>
              <Button variant="outlined" size="small" onClick={() => void copyEin()} sx={{ borderRadius: controlRadius }}>
                Copy EIN
              </Button>
              <Button variant="outlined" size="small" href={IRS_TEOS_URL} target="_blank" rel="noopener noreferrer" sx={{ borderRadius: controlRadius }}>
                IRS Tax Exempt Search
              </Button>
            </>
          )}
          {app.org_type === 'school' && (
            <Button variant="outlined" size="small" href={NCES_SCHOOL_SEARCH_URL} target="_blank" rel="noopener noreferrer" sx={{ borderRadius: controlRadius }}>
              NCES school search
            </Button>
          )}
        </Box>
      )}

      {(app.status === 'pending_review' || app.status === 'approved') && (
        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <TextField
            id={noteId}
            label={app.status === 'approved' ? 'Reason for ending (shown to the applicant)' : 'Note to the applicant (optional)'}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            size="small"
            multiline
            minRows={2}
            disabled={working}
            slotProps={{ htmlInput: { maxLength: 500 } }}
            sx={monitorFieldSx}
          />
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            {app.status === 'pending_review' ? (
              <>
                <Button variant="contained" disabled={working} onClick={() => void run(() => decideProgramApplication(app.id, true, note))} sx={{ borderRadius: controlRadius, minHeight: 44 }}>
                  Approve for 12 months
                </Button>
                <Button variant="outlined" color="error" disabled={working} onClick={() => setConfirm('decline')} sx={{ borderRadius: controlRadius, minHeight: 44 }}>
                  Decline
                </Button>
              </>
            ) : (
              <Button variant="outlined" color="error" disabled={working} onClick={() => setConfirm('end')} sx={{ borderRadius: controlRadius, minHeight: 44 }}>
                End plan now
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
        title={confirm === 'end' ? `End the free plan for ${app.org_name}?` : `Decline ${app.org_name}?`}
        description={confirm === 'end'
          ? 'Monitor access stops now and the account goes back to its previous plan. Its sites and history are kept, and it can apply again.'
          : 'The applicant gets an email saying the application was not approved, with your note if you added one. They can apply again.'}
        confirmLabel={confirm === 'end' ? 'End plan' : 'Decline'}
        busyLabel={confirm === 'end' ? 'Ending…' : 'Declining…'}
        busy={working}
        onConfirm={() => void run(() => confirm === 'end' ? revokeProgramMembership(app.id, note) : decideProgramApplication(app.id, false, note))}
        onCancel={() => setConfirm(null)}
      />
    </BezelCard>
  );
}

export default ProgramReviewCard;
