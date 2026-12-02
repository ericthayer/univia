import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import ToggleButton from '@mui/material/ToggleButton';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { UserTier } from '../types/auth';
import { USER_TIERS } from '../config/tierConfig';
import Icon from '../components/ui/Icon';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { SectionHeader } from '../components/ui/SectionHeader/SectionHeader';
import { BezelCard } from '../components/ui/BezelCard/BezelCard';
import { ArrowButton } from '../components/ui/ArrowButton/ArrowButton';
import { TonePill } from '../components/ui/TonePill/TonePill';
import { SignUpIncentive } from '../components/pricing/SignUpIncentive/SignUpIncentive';
import { ProgramPlans } from '../components/programs/ProgramPlans/ProgramPlans';
import { ROUTE_PATHS } from '../config/navigation';
import { SegmentedToggleGroup } from '../components/ui/SegmentedToggleGroup/SegmentedToggleGroup';
import { CHECKOUT_NOTICES, useMonitorCheckout } from '../hooks/useMonitorCheckout';
import type { BillingInterval } from '../services/billing.service';

const FAQS = [
  {
    question: 'Does Univia make my site compliant or protect me from lawsuits?',
    answer:
      'No tool can guarantee that. Univia finds many common WCAG issues. Monitor adds weekly scans, a fix tracker and a dated Accessibility Remediation Record you and your attorney can use. Automated scans cannot catch every issue, so pair them with manual review.',
  },
  {
    question: 'Is the Free plan really free?',
    answer:
      'Yes. The Free plan has no time limit and no card required. It includes unlimited site audits and 5 demand letter analyses a month. Monitor removes the letter cap and adds weekly scans, alerts and a remediation record.',
  },
  {
    question: 'How does annual billing work?',
    answer:
      'Monitor is $9 a month, or $90 a year, which is two months free. It covers one site. Extra sites are planned at $5 a month, or $50 a year.',
  },
  {
    question: 'Can I upgrade or downgrade anytime?',
    answer:
      "Monitor isn't on sale yet. When it opens, upgrades will take effect immediately and downgrades at the end of your billing cycle.",
  },
  {
    question: 'Do you offer free plans for schools and nonprofits?',
    answer:
      'Yes. Teachers, students and school staff can confirm a school email for a free Education plan with Monitor for 1 site. Nonprofits, schools, districts and libraries can apply for a free Nonprofit & School plan with Monitor for up to 3 sites. Both last 12 months and renew when you confirm you are still eligible.',
  },
] as const;

/** Agency is sold by conversation until its features exist. */
const AGENCY_CONTACT_HREF = 'mailto:hello@univia.help?subject=Univia%20Agency';

export default function Pricing() {
  const { isRegistered, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Yearly first: Stripe's flat per-charge fee costs twice as much, as a share, on monthly.
  const [interval, setBillingInterval] = useState<BillingInterval>('year');
  const checkout = useMonitorCheckout(searchParams.get('checkout') === 'cancelled' ? CHECKOUT_NOTICES.cancelled : '');

  const handleSelectPlan = (tier: UserTier) => {
    // A restoring session reads as signed out; ignore clicks until it resolves.
    if (authLoading) return;

    // Guests (anonymous sessions) have no settings page; send them to sign up.
    if (!isRegistered) {
      navigate(ROUTE_PATHS.SIGN_UP);
      return;
    }

    if (tier === 'basic') {
      navigate('/settings');
    } else {
      void checkout.start(interval);
    }
  };

  const tiers: UserTier[] = ['basic', 'pro', 'enterprise'];

  return (
    <PageCanvas maxWidth="lg">
      <PageHeader
        eyebrow="Plans"
        title="Choose Your Plan"
        description="Start free. Monitor a site for $9 a month, or $90 a year."
      />

      <Box sx={{ display: 'flex', justifyContent: 'center', mb: 3 }}>
        <SegmentedToggleGroup
          exclusive
          value={interval}
          onChange={(_, next: BillingInterval | null) => next && setBillingInterval(next)}
          aria-label="Billing period"
        >
          <ToggleButton value="year">Yearly, 2 months free</ToggleButton>
          <ToggleButton value="month">Monthly</ToggleButton>
        </SegmentedToggleGroup>
      </Box>

      <Box
        component="ul"
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))',
          gap: 3,
          listStyle: 'none',
          m: 0,
          p: 0,
          mb: { xs: 6, md: 10 },
        }}
      >
        {tiers.map((tier, index) => {
          const config = USER_TIERS[tier];
          const isCurrentTier = profile?.tier === tier;
          const isFree = tier === 'basic';
          const isPopular = tier === 'pro';
          const annualPrice = interval === 'year' ? config.annualPrice : undefined;
          const yearly = Boolean(annualPrice);
          const price = isFree ? '$0' : annualPrice ?? config.price.split('/')[0];
          // A period only reads correctly after a numeric price ("$9"), not after "Custom".
          const period = !isFree && price.startsWith('$') ? (yearly ? '/year' : '/month') : null;
          const titleId = `plan-${tier}-name`;

          return (
            <Box component="li" key={tier} sx={{ display: 'flex', minWidth: 0 }}>
              <BezelCard
                component="article"
                aria-labelledby={titleId}
                reveal={index}
                sx={{ gap: 3 }}
                style={{ width: '100%' }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                  <Typography id={titleId} variant="h5" component="h2" sx={{ fontWeight: 700 }}>
                    {config.name}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                    {isPopular && <TonePill variant="solid">Most Popular</TonePill>}
                    {isCurrentTier && (
                      <TonePill tone="success" dot>
                        Current Plan
                      </TonePill>
                    )}
                  </Box>
                </Box>

                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
                    <Typography variant="metric" component="p">
                      {price}
                    </Typography>
                    {period && (
                      <Typography variant="body1" color="text.secondary" component="span">
                        {period}
                      </Typography>
                    )}
                  </Box>
                  {isFree && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      Forever
                    </Typography>
                  )}
                  {config.annualPrice && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      {yearly ? `or ${config.price}/month` : `or ${config.annualPrice}/year`} for your first site
                    </Typography>
                  )}
                </Box>

                <Box
                  component="ul"
                  sx={{
                    listStyle: 'none',
                    m: 0,
                    p: 0,
                    pt: 3,
                    flexGrow: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.5,
                    borderTop: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  {[
                    ...config.features.map((label) => ({ label, planned: false })),
                    ...(config.plannedFeatures ?? []).map((label) => ({ label, planned: true })),
                  ].map(({ label: feature, planned }) => (
                    <Box component="li" key={feature} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                      <Box
                        aria-hidden="true"
                        sx={{
                          width: 20,
                          height: 20,
                          mt: 0.25,
                          borderRadius: '50%',
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                          bgcolor: 'action.hover',
                          color: 'success.main',
                          fontSize: '0.875rem',
                        }}
                      >
                        <Icon name="check_circle" />
                      </Box>
                      <Typography variant="body2">
                        {feature}
                        {planned && (
                          <Typography component="span" variant="body2" color="text.secondary">
                            {' '}(coming soon)
                          </Typography>
                        )}
                      </Typography>
                    </Box>
                  ))}
                </Box>

                <Box>
                  {tier === 'enterprise' && !isCurrentTier ? (
                    <ArrowButton variant="outlined" size="large" fullWidth href={AGENCY_CONTACT_HREF}>
                      Contact us
                    </ArrowButton>
                  ) : (
                    <ArrowButton
                      variant={isPopular ? 'contained' : 'outlined'}
                      size="large"
                      fullWidth
                      onClick={() => handleSelectPlan(tier)}
                      disabled={isCurrentTier || authLoading || (isPopular && checkout.pending)}
                    >
                      {isCurrentTier
                        ? 'Current Plan'
                        : isFree
                          ? isRegistered
                            ? 'Your Plan'
                            : 'Get Started'
                          : isPopular && checkout.pending
                            ? 'Opening checkout…'
                            : 'Upgrade'}
                    </ArrowButton>
                  )}
                  {tier === 'pro' && (
                    <Typography
                      role="status"
                      variant="body2"
                      color="text.secondary"
                      sx={{ mt: checkout.notice ? 1.5 : 0 }}
                    >
                      {checkout.notice}
                    </Typography>
                  )}
                </Box>
              </BezelCard>
            </Box>
          );
        })}
      </Box>

      {!authLoading && !isRegistered && <SignUpIncentive />}

      <ProgramPlans />

      <Box component="section" aria-labelledby="pricing-faq-title">
        <SectionHeader id="pricing-faq-title" title="Frequently Asked Questions" />
        <BezelCard padding="none" sx={{ overflow: 'hidden' }}>
          {FAQS.map(({ question, answer }) => (
            <Accordion
              key={question}
              disableGutters
              square
              elevation={0}
              slotProps={{ heading: { component: 'h3' } }}
              sx={{
                bgcolor: 'transparent',
                backgroundImage: 'none',
                border: 0,
                '&::before': { display: 'none' },
                '& + &': { borderTop: '1px solid', borderColor: 'divider' },
              }}
            >
              <AccordionSummary
                expandIcon={<Icon name="expand_more" style={{ fontSize: 24 }} aria-hidden />}
                sx={{
                  minHeight: 64,
                  px: 3,
                  '& .MuiAccordionSummary-content': { my: 1.5 },
                  '& .MuiAccordionSummary-expandIconWrapper': {
                    transition: (theme) =>
                      `transform ${theme.transitions.duration.slow}ms ${theme.transitions.easing.spring}`,
                  },
                }}
              >
                <Typography variant="subtitle1" component="span" sx={{ fontWeight: 600 }}>
                  {question}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: 3, pt: 0, pb: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  {answer}
                </Typography>
              </AccordionDetails>
            </Accordion>
          ))}
        </BezelCard>
      </Box>
    </PageCanvas>
  );
}
