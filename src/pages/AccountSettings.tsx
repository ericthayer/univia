import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useState, useEffect, useCallback, FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { USER_TIERS } from '../config/tierConfig';
import { supabase } from '../services/supabaseClient';
import Icon from '../components/ui/Icon';
import { ArrowButton } from '../components/ui/ArrowButton/ArrowButton';
import { ScanAlertsCard } from '../components/monitor/ScanAlertsCard/ScanAlertsCard';
import { SubscriptionPanel } from '../components/billing/SubscriptionPanel/SubscriptionPanel';
import { DeleteAccountDialog } from '../components/account/DeleteAccountDialog/DeleteAccountDialog';
import { ProgramPlanPanel } from '../components/programs/ProgramPlanPanel/ProgramPlanPanel';
import { getProgramStatus, type ProgramStatus } from '../services/programs.service';
import { useMySubscription } from '../hooks/useMySubscription';
import { subscriptionGrantsAccess, subscriptionIsOpen } from '../services/billing.service';
import { clearDeletedSession } from '../services/account.service';
import { BezelCard } from '../components/ui/BezelCard/BezelCard';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { SectionHeader } from '../components/ui/SectionHeader/SectionHeader';
import { TonePill } from '../components/ui/TonePill/TonePill';
import { validatePasswordChange } from '../utils/validation';
import { controlRadius } from '../theme/tokens';

const WIDE = '@container (min-width: 900px)';

// Control fields: the theme paints the whole TextField root (helper text included)
// with a square background. Clear it on the root and paint the outlined input
// instead, so corners and helper text sit on the card surface.
const controlFieldSx = {
  borderRadius: controlRadius,
  bgcolor: 'transparent',
  '& .MuiOutlinedInput-root': { borderRadius: controlRadius, minHeight: 48, pl: 0.5, bgcolor: 'background.default' },
  '& .MuiOutlinedInput-input': { px: 2 },
  '& .MuiInputLabel-root': { ml: 1 },
  '& .MuiFormHelperText-root': { mx: 2, mt: 1 },
} as const;

const controlButtonSx = {
  borderRadius: controlRadius,
  minHeight: 48,
  px: 3,
  '&.Mui-disabled': { bgcolor: 'action.disabledBackground', color: 'text.disabled' },
} as const;

interface AuditUsage {
  used: number;
  /** -1 means no cap. */
  limit: number;
}

function parseAuditUsage(value: unknown): AuditUsage | null {
  if (typeof value !== 'object' || value === null) return null;
  const { used, limit } = value as Record<string, unknown>;
  return typeof used === 'number' && typeof limit === 'number' ? { used, limit } : null;
}

export default function AccountSettings() {
  const { user, profile, refreshProfile, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [auditUsage, setAuditUsage] = useState<AuditUsage | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [programStatus, setProgramStatus] = useState<ProgramStatus | null>(null);
  const [searchParams] = useSearchParams();
  // Stripe Checkout returns here with ?checkout=success; the webhook grants Monitor.
  const [confirmCheckout] = useState(() => searchParams.get('checkout') === 'success');
  const { subscription, confirmation, loadError, reload } = useMySubscription(user?.id, {
    confirmCheckout,
    onConfirmed: () => void refreshProfile(),
  });

  // The same monthly count the server enforces (my_audit_usage(), in
  // 20261108050610_enforce_plan_limits), not every audit row ever saved.
  const fetchAuditCount = useCallback(async () => {
    if (!user) return;

    const { data, error } = await supabase.rpc('my_audit_usage');
    const usage = error ? null : parseAuditUsage(data);
    if (usage) {
      setAuditUsage(usage);
    }
  }, [user]);

  // Free programs (Education, Nonprofit & School, Advent): name, end date and
  // renewal date for the plan card. A failed load just hides that part.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void getProgramStatus().then((result) => {
      if (!cancelled) setProgramStatus(result.ok ? result.value : null);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      navigate('/');
      return;
    }

    if (profile) {
      setFullName(profile.full_name);
      fetchAuditCount();
    }
  }, [user, profile, navigate, fetchAuditCount]);

  const handleSave = async () => {
    if (!profile) return;

    setSaving(true);
    setError(null);
    setSuccess(false);

    const { error } = await supabase
      .from('user_profiles')
      .update({ full_name: fullName })
      .eq('id', profile.id);

    if (error) {
      setError(error.message);
    } else {
      setSuccess(true);
      await refreshProfile();
      setTimeout(() => setSuccess(false), 3000);
    }

    setSaving(false);
  };

  const handlePasswordUpdate = async () => {
    setPasswordError(null);
    setPasswordSuccess(false);

    const validationError = validatePasswordChange(newPassword, confirmNewPassword);
    if (validationError) {
      setPasswordError(validationError);
      return;
    }

    setPasswordSaving(true);

    try {
      const { error } = await updatePassword(newPassword);
      if (error) {
        setPasswordError(error.message);
      } else {
        setPasswordSuccess(true);
        setNewPassword('');
        setConfirmNewPassword('');
      }
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setPasswordSaving(false);
    }
  };

  // The account is already gone server-side: clear this browser's session and leave.
  const finishDeletion = async () => {
    // Leave the signed-in route first: signing out while still on it lets the
    // route guard win and send the person to Sign In instead of Home.
    navigate('/', { replace: true });
    await clearDeletedSession();
  };

  if (!profile) return null;

  const tierConfig = USER_TIERS[profile.tier];
  const tierVariant = profile.tier === 'enterprise' ? 'solid' : profile.tier === 'pro' ? 'tonal' : 'outline';
  const auditCount = auditUsage?.used ?? 0;
  const auditLimit = auditUsage?.limit ?? profile.audit_limit;
  const usagePercentage = auditLimit > 0 ? (auditCount / auditLimit) * 100 : 0;
  const limitLabel = auditLimit === -1 ? 'Unlimited' : auditLimit;

  const submitProfile = (event: FormEvent) => {
    event.preventDefault();
    if (saving || fullName === profile.full_name) return;
    handleSave();
  };

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    if (passwordSaving || !newPassword || !confirmNewPassword) return;
    handlePasswordUpdate();
  };

  return (
    <PageCanvas>
      <PageHeader
        eyebrow="Account"
        title="Account Settings"
        description="Manage your profile, password, and plan."
      />

      <Box
        sx={{
          display: 'grid',
          gap: 3,
          gridTemplateColumns: 'minmax(0, 1fr)',
          alignItems: 'start',
          [WIDE]: { gridTemplateColumns: 'minmax(0, 7fr) minmax(0, 5fr)' },
        }}
      >
        <Box sx={{ display: 'grid', gap: 3, minWidth: 0 }}>
          <BezelCard component="section" aria-labelledby="profile-heading" reveal={0}>
            <SectionHeader id="profile-heading" title="Profile" dense />

            {success && (
              <Alert severity="success" sx={{ mb: 2, borderRadius: 3 }}>
                Profile updated successfully
              </Alert>
            )}
            {error && (
              <Alert severity="error" sx={{ mb: 2, borderRadius: 3 }}>
                {error}
              </Alert>
            )}

            <Box component="form" onSubmit={submitProfile} noValidate sx={{ display: 'grid', gap: 2.5 }}>
              <TextField
                label="Full Name"
                value={fullName}
                autoComplete="name"
                onChange={(e) => setFullName(e.target.value)}
                fullWidth
                sx={controlFieldSx}
              />

              <TextField
                label="Email"
                value={profile.email}
                fullWidth
                disabled
                helperText="Email cannot be changed"
                sx={controlFieldSx}
              />

              <Box>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={saving || fullName === profile.full_name}
                  sx={controlButtonSx}
                >
                  {saving ? 'Saving…' : 'Save Changes'}
                </Button>
              </Box>
            </Box>
          </BezelCard>

          <BezelCard component="section" aria-labelledby="security-heading" reveal={1}>
            <SectionHeader id="security-heading" title="Security" dense />
            <Typography variant="body2" color="text.secondary" sx={{ mt: -1, mb: 2.5 }}>
              Update your account password.
            </Typography>

            {passwordSuccess && (
              <Alert severity="success" sx={{ mb: 2, borderRadius: 3 }}>
                Password updated successfully
              </Alert>
            )}
            {passwordError && (
              <Alert severity="error" sx={{ mb: 2, borderRadius: 3 }}>
                {passwordError}
              </Alert>
            )}

            <Box component="form" onSubmit={submitPassword} noValidate sx={{ display: 'grid', gap: 2.5 }}>
              <TextField
                fullWidth
                label="New Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                sx={controlFieldSx}
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">
                        <Button
                          size="small"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-pressed={showPassword}
                          aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
                          sx={{ minHeight: 40, minWidth: 56, borderRadius: controlRadius, mr: 0.5 }}
                        >
                          {showPassword ? 'Hide' : 'Show'}
                        </Button>
                      </InputAdornment>
                    ),
                  },
                }}
              />

              <TextField
                fullWidth
                label="Confirm New Password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                sx={controlFieldSx}
              />

              <Box>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={passwordSaving || !newPassword || !confirmNewPassword}
                  sx={controlButtonSx}
                >
                  {passwordSaving ? 'Updating…' : 'Update Password'}
                </Button>
              </Box>
            </Box>
          </BezelCard>
        </Box>

        <Box sx={{ display: 'grid', gap: 3, minWidth: 0 }}>
          <BezelCard component="section" aria-labelledby="plan-heading" reveal={2}>
            <SectionHeader
              id="plan-heading"
              title="Current Plan"
              dense
              action={<TonePill variant={tierVariant}>{tierConfig.name}</TonePill>}
            />

            <Typography variant="h4" component="p" sx={{ fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
              {/* Program members pay nothing unless they also hold a paid subscription. */}
              {programStatus?.membership && !loadError && !subscriptionGrantsAccess(subscription)
                ? USER_TIERS.basic.price
                : tierConfig.price}
            </Typography>

            <Typography variant="eyebrow" component="p" sx={{ mt: 3, mb: 1.5 }}>
              Included
            </Typography>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.25 }}>
              {tierConfig.features.map((feature: string) => (
                <Box component="li" key={feature} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}>
                  <Box aria-hidden="true" sx={{ color: 'success.main', display: 'flex', mt: '3px' }}>
                    <Icon name="check_circle" style={{ fontSize: 18 }} />
                  </Box>
                  <Typography variant="body2">{feature}</Typography>
                </Box>
              ))}
            </Box>

            {/* Mounted before the status loads so the plan details are announced when they appear. */}
            <Box aria-live="polite">
              <ProgramPlanPanel
                status={programStatus}
                includeEnded={profile.tier === 'basic'}
                lapsesToFree={profile.tier === 'pro' && !loadError && !subscriptionGrantsAccess(subscription)}
              />
            </Box>

            <SubscriptionPanel subscription={subscription} confirmation={confirmation} loadError={loadError} onRetry={reload} />

            {/* An unpaid or incomplete plan is fixed in billing; a new Checkout would be refused. */}
            {profile.tier === 'basic' && confirmation === 'idle' && !subscriptionIsOpen(subscription) && (
              <Box sx={{ mt: 3 }}>
                <ArrowButton onClick={() => navigate('/pricing')} startIcon={<Icon name="workspace_premium" />}>
                  Upgrade to {USER_TIERS.pro.name}
                </ArrowButton>
              </Box>
            )}
          </BezelCard>

          <BezelCard component="section" aria-labelledby="usage-heading" reveal={3}>
            <SectionHeader id="usage-heading" title="Usage" dense />

            <Typography variant="eyebrow" component="p" sx={{ mb: 1 }}>
              Audits this month
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mb: 2 }}>
              <Typography variant="h3" component="p" sx={{ fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.03em' }}>
                {auditCount}
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                of {limitLabel}
              </Typography>
            </Box>

            {auditLimit > 0 && (
              <LinearProgress
                variant="determinate"
                value={Math.min(usagePercentage, 100)}
                aria-label="Audits this month against your plan limit"
                sx={{
                  height: 6,
                  borderRadius: 999,
                  bgcolor: 'action.hover',
                  '& .MuiLinearProgress-bar': {
                    borderRadius: 999,
                    bgcolor: usagePercentage > 90 ? 'error.main' : 'primary.main',
                  },
                }}
              />
            )}

            {usagePercentage > 90 && profile.tier === 'basic' && (
              <Alert severity="warning" sx={{ mt: 2, borderRadius: 3 }}>
                You've used {auditCount} of {auditLimit} audits this month. {USER_TIERS.pro.name} has no audit cap.
              </Alert>
            )}
          </BezelCard>

          <ScanAlertsCard />
        </Box>
      </Box>

      <BezelCard component="section" aria-labelledby="danger-heading" reveal={4} style={{ marginTop: 24 }}>
        <SectionHeader id="danger-heading" title="Danger Zone" dense />
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: '60ch' }}>
          Once you delete your account, there is no going back. This action cannot be undone.
        </Typography>
        <Box sx={{ mt: 2.5 }}>
          <Button
            variant="contained"
            color="error"
            onClick={() => setDeleteOpen(true)}
            aria-haspopup="dialog"
            sx={{ borderRadius: controlRadius, minHeight: 48, px: 3 }}
          >
            Delete Account
          </Button>
        </Box>
      </BezelCard>

      <DeleteAccountDialog
        open={deleteOpen}
        subscription={subscriptionGrantsAccess(subscription) ? 'active' : loadError ? 'unknown' : 'none'}
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => void finishDeletion()}
      />
    </PageCanvas>
  );
}
