import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { peekReturnTo } from '../../utils/returnTo';
import Link from '@mui/material/Link';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useAuth } from '../../contexts/AuthContext';
import Icon from '../../components/ui/Icon';
import { ArrowButton } from '../../components/ui/ArrowButton/ArrowButton';
import {
  AuthAlert,
  AuthDivider,
  AuthField,
  AuthSplitLayout,
  OAuthButton,
  PasswordField,
  AuthLink,
} from '../../components/auth/AuthShell/AuthShell';
import { getAuthErrorMessage } from '../../utils/authError';

export default function SignUp() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { user, signUp, signInWithOAuth, resendConfirmation } = useAuth();
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  // A guest who already submitted sign-up comes back to the inbox step.
  const guestPendingEmail = user?.is_anonymous && user.new_email ? user.new_email : null;
  const pendingEmail = showForm ? null : submittedEmail ?? guestPendingEmail;
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const { error, needsEmailConfirmation } = await signUp(email, password, fullName);
      if (error) {
        setError(error.message);
      } else if (needsEmailConfirmation) {
        setResendState('idle');
        setShowForm(false);
        setSubmittedEmail(email.trim());
      } else {
        navigate(peekReturnTo());
      }
    } catch {
      setError('An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!pendingEmail) return;
    setError(null);
    setResendState('sending');
    const { error } = await resendConfirmation(pendingEmail);
    if (error) {
      setError(getAuthErrorMessage(error, 'Could not resend the email. Please try again in a minute.'));
      setResendState('idle');
    } else {
      setResendState('sent');
    }
  };

  const handleUseDifferentEmail = () => {
    setError(null);
    setResendState('idle');
    setSubmittedEmail(null);
    setShowForm(true);
  };

  const handleSocialSignIn = async (provider: 'google' | 'github' | 'apple') => {
    setError(null);
    try {
      const { error } = await signInWithOAuth(provider, { linkAnonymous: true });
      if (error) setError(getAuthErrorMessage(error, `Failed to sign up with ${provider}`));
    } catch {
      setError(`Failed to sign up with ${provider}`);
    }
  };

  return (
    <AuthSplitLayout
      headline="Start with a free account."
      description="Audit your sites and analyze demand letters. The Free plan includes:"
      points={[
        'Automated WCAG 2.2 audits',
        'Basic demand letter analysis',
        'Remediation task manager',
        'Community access',
      ]}
      title="Get started"
      subtitle={
        <>
          Create your account to start auditing,
          <br />
          or go back to the <AuthLink to="/">app</AuthLink>
        </>
      }
    >
      {error && <AuthAlert severity="error">{error}</AuthAlert>}

      {pendingEmail ? (
        <Stack spacing={2.5}>
          <AuthAlert severity="success">
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600, mb: 0.5 }}>
              Check your inbox
            </Typography>
            We sent a confirmation link to <strong>{pendingEmail}</strong>. Open it to finish creating your
            account. You&apos;ll be signed in when you do.
          </AuthAlert>
          {resendState === 'sent' && (
            <AuthAlert severity="success">A new link is on its way. It can take a minute to arrive.</AuthAlert>
          )}
          <ArrowButton fullWidth type="button" onClick={handleResend} disabled={resendState === 'sending'}>
            {resendState === 'sending' ? 'Sending...' : 'Resend email'}
          </ArrowButton>
          <Typography variant="body2" align="center" color="text.secondary">
            Wrong address?{' '}
            <Link component="button" type="button" onClick={handleUseDifferentEmail} color="inherit" sx={{ verticalAlign: 'baseline' }}>
              Use a different email
            </Link>
          </Typography>
        </Stack>
      ) : (
        <>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
          <OAuthButton
            startIcon={<Icon name="github" />}
            aria-label="Sign up with GitHub"
            onClick={() => handleSocialSignIn('github')}
          >
            GitHub
          </OAuthButton>
          <OAuthButton
            startIcon={<Icon name="google" />}
            aria-label="Sign up with Google"
            onClick={() => handleSocialSignIn('google')}
          >
            Google
          </OAuthButton>
        </Box>

        <AuthDivider />

        <form onSubmit={handleSubmit}>
          <Stack spacing={2.5}>
            <AuthField
              id="signup-name"
              label="Full name"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <AuthField
              id="signup-email"
              label="Email address"
              autoComplete="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <PasswordField
              id="signup-password"
              label="Password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              visible={showPassword}
              onToggleVisible={() => setShowPassword(!showPassword)}
            />

            <ArrowButton fullWidth type="submit" disabled={loading}>
              {loading ? 'Creating account...' : 'Create Account'}
            </ArrowButton>

            <Typography variant="body2" align="center" color="text.secondary">
              Already have an account?{' '}
              <AuthLink to="/signin">Sign in</AuthLink>
            </Typography>
          </Stack>
        </form>
        </>
      )}

      <Typography variant="caption" color="text.secondary" align="center" display="block" sx={{ mt: 6 }}>
        By creating an account, you agree to Univia's
        <br />
        <Link href="#" color="inherit">Terms of Service</Link> and{' '}
        <Link href="#" color="inherit">Privacy Policy</Link>.
      </Typography>
    </AuthSplitLayout>
  );
}
