import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router-dom';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { TonePill } from '../../ui/TonePill/TonePill';
import type { Tone } from '../../ui/tone';
import { PROGRAM_PLANS } from '../../../config/tierConfig';
import { ROUTE_PATHS } from '../../../config/navigation';
import { controlRadius } from '../../../theme/tokens';
import { withdrawProgramApplication, type ProgramStatus } from '../../../services/programs.service';
import { formatProgramDate } from '../formatProgramDate';
import { ConfirmActionDialog } from '../ConfirmActionDialog/ConfirmActionDialog';

export interface ProgramStatusCardProps {
  status: ProgramStatus;
  onChanged: () => void;
}

interface View {
  tone: Tone;
  pill: string;
  title: string;
  body: string;
  monitorLink?: boolean;
  withdraw?: boolean;
}

function view({ membership, application, last_closed: closed }: ProgramStatus): View | null {
  if (application?.status === 'awaiting_email') {
    return {
      tone: 'info',
      pill: 'Check your email',
      title: `Confirm ${application.school_email ?? 'your school email'}`,
      body: 'We sent a confirmation link. It expires in 48 hours. Not there? Check spam, or fill in the form again to send a new link.',
      withdraw: true,
    };
  }
  if (application?.status === 'pending_review') {
    return {
      tone: 'warning',
      pill: 'In review',
      title: `${PROGRAM_PLANS[application.track].name} application for ${application.org_name}`,
      body: `Submitted ${formatProgramDate(application.created_at)}. We review every application by hand and email you when it is decided.`,
      withdraw: true,
    };
  }
  if (membership) {
    const plan = PROGRAM_PLANS[membership.track].name;
    return {
      tone: membership.renewal_open && membership.track !== 'advent' ? 'warning' : 'success',
      pill: membership.renewal_open && membership.track !== 'advent' ? 'Renew soon' : 'Active',
      title: `Your ${plan} plan is active`,
      body: `${membership.org_name} · Monitor for ${membership.site_limit === 1 ? '1 site' : `${membership.site_limit} sites`} until ${formatProgramDate(membership.expires_at)}.${
        membership.track === 'advent'
          ? ' This free year can’t be renewed. In its last 30 days you can apply for an Education or Nonprofit & School plan below.'
          : membership.renewal_open
            ? ' Renew below to keep it for another 12 months, added to the time you have left.'
            : ' Renewal opens 30 days before it ends.'
      }`,
      monitorLink: true,
    };
  }
  if (closed) {
    const plan = PROGRAM_PLANS[closed.track].name;
    const what = closed.status === 'expired' ? 'ended' : closed.status === 'revoked' ? 'was ended by Univia' : 'was not approved';
    return {
      tone: closed.status === 'expired' ? 'neutral' : 'error',
      pill: closed.status === 'expired' ? 'Ended' : closed.status === 'revoked' ? 'Ended' : 'Not approved',
      title: `Your ${plan} plan ${what}`,
      body: `${closed.decision_note ? `Note from the reviewer: ${closed.decision_note} ` : ''}You can apply again below. Your account, sites and history are kept.`,
    };
  }
  return null;
}

/** Where the caller stands: membership, application in progress, or the last decision. */
export function ProgramStatusCard({ status, onChanged }: ProgramStatusCardProps) {
  const [working, setWorking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');
  const current = view(status);
  if (!current) return null;

  const withdraw = async () => {
    setWorking(true);
    const result = await withdrawProgramApplication();
    setWorking(false);
    setConfirming(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    onChanged();
  };

  return (
    <BezelCard component="section" aria-labelledby="program-status-title" sx={{ gap: 1.5 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, flexWrap: 'wrap' }}>
        <Typography id="program-status-title" variant="h6" component="h2">
          {current.title}
        </Typography>
        <TonePill tone={current.tone} dot>
          {current.pill}
        </TonePill>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: '68ch' }}>
        {current.body}
      </Typography>
      {(current.monitorLink || current.withdraw) && (
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mt: 1 }}>
          {current.monitorLink && (
            <Button component={RouterLink} to={ROUTE_PATHS.MONITOR} variant="contained" sx={{ borderRadius: controlRadius, minHeight: 44 }}>
              Open Monitor
            </Button>
          )}
          {current.withdraw && (
            <Button variant="outlined" onClick={() => setConfirming(true)} disabled={working} sx={{ borderRadius: controlRadius, minHeight: 44 }}>
              {working ? 'Withdrawing…' : 'Withdraw application'}
            </Button>
          )}
        </Box>
      )}
      <Typography role="status" aria-live="polite" variant="body2" color="error">
        {message}
      </Typography>
      <ConfirmActionDialog
        open={confirming}
        title="Withdraw your application?"
        description={status.application?.status === 'awaiting_email'
          ? 'The confirmation link we sent will stop working. You can start again any time.'
          : 'It leaves the review queue and you will need to fill in the form again to reapply.'}
        confirmLabel="Withdraw"
        busyLabel="Withdrawing…"
        busy={working}
        onConfirm={() => void withdraw()}
        onCancel={() => setConfirming(false)}
      />
    </BezelCard>
  );
}

export default ProgramStatusCard;
