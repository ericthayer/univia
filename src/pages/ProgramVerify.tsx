import { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { BezelCard } from '../components/ui/BezelCard/BezelCard';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { usePrivatePageMeta } from '../hooks/usePrivatePageMeta';
import { useAuth } from '../contexts/AuthContext';
import { ROUTE_PATHS } from '../config/navigation';
import { confirmProgramEmail, isProgramToken, type ConfirmResult } from '../services/programs.service';
import { controlRadius } from '../theme/tokens';

type Status = 'idle' | 'working' | 'done' | 'error';

const RESULT_COPY: Record<ConfirmResult, { title: string; body: string }> = {
  approved: {
    title: 'Your Education plan is active',
    body: 'Thanks for confirming. Monitor is now on for your account for the next 12 months.',
  },
  pending_review: {
    title: 'Email confirmed',
    body: 'We do not recognize this as a school domain, so a person will review it. We will email you when it is decided.',
  },
  expired: {
    title: 'This link has expired',
    body: 'Links last 48 hours. Request a new one from the Education plan page.',
  },
  email_in_use: {
    title: 'This school email is already in use',
    body: 'Another Univia account has an active Education plan with this address.',
  },
  invalid: {
    title: 'This link is not valid',
    body: 'It may have been used already. Open the most recent confirmation email, or request a new link.',
  },
};

/**
 * Landing page for the confirmation link in the Education plan email. Asks
 * before confirming, so link scanners in mail clients cannot use the token.
 */
export default function ProgramVerify() {
  usePrivatePageMeta();
  const { isRegistered, refreshProfile } = useAuth();
  const [params] = useSearchParams();
  const token = params.get('token');
  const valid = isProgramToken(token);
  const [status, setStatus] = useState<Status>('idle');
  const [result, setResult] = useState<ConfirmResult | null>(valid ? null : 'invalid');
  const [message, setMessage] = useState('');

  const confirm = async () => {
    if (!valid) return;
    setStatus('working');
    setMessage('');
    const response = await confirmProgramEmail(token);
    if (!response.ok) {
      setStatus('error');
      setMessage(response.message);
      return;
    }
    setStatus('done');
    setResult(response.value);
    if (response.value === 'approved' && isRegistered) void refreshProfile();
  };

  const copy = result ? RESULT_COPY[result] : null;

  return (
    <PageCanvas>
      <PageHeader eyebrow="Free plans" title="Confirm your school email" />
      <Box sx={{ maxWidth: 560 }}>
        <BezelCard component="section" aria-labelledby="program-verify-title" aria-live="polite">
          <Typography id="program-verify-title" variant="h6" component="h2" sx={{ mb: 1 }}>
            {copy ? copy.title : 'Confirm this address for your Education plan?'}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
            {copy ? copy.body : 'This confirms that you can receive email at your school address.'}
          </Typography>
          {!copy && (
            <Button variant="contained" onClick={() => void confirm()} disabled={status === 'working'} sx={{ borderRadius: controlRadius, minHeight: 44 }}>
              {status === 'working' ? 'Confirming…' : 'Confirm school email'}
            </Button>
          )}
          {result === 'approved' && (
            <Button component={RouterLink} to={ROUTE_PATHS.MONITOR} variant="contained" sx={{ borderRadius: controlRadius, minHeight: 44 }}>
              Open Monitor
            </Button>
          )}
          {(result === 'expired' || result === 'invalid' || result === 'pending_review') && (
            <Button component={RouterLink} to={`${ROUTE_PATHS.PROGRAMS}?track=educator`} variant="outlined" sx={{ borderRadius: controlRadius, minHeight: 44 }}>
              Go to the Education plan
            </Button>
          )}
          <Typography role="status" variant="body2" color="error" sx={{ mt: 2, minHeight: '1.5em' }}>
            {message}
          </Typography>
        </BezelCard>
      </Box>
    </PageCanvas>
  );
}
