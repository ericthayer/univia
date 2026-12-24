import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router-dom';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import Icon from '../../ui/Icon';
import { srOnly } from '../../ui/srOnly';
import { GUEST_ALLOWANCE, USER_TIERS } from '../../../config/tierConfig';
import { publicSectionGap } from '../../../theme/tokens';
import { ROUTE_PATHS } from '../../../config/navigation';

interface ComparisonRow {
  label: string;
  guest: string;
  account: string;
}

const ROWS: readonly ComparisonRow[] = [
  { label: 'Site audits', guest: GUEST_ALLOWANCE.audits, account: 'Unlimited' },
  { label: 'Demand letter analyses', guest: GUEST_ALLOWANCE.letters, account: '5 per month' },
  { label: 'Audit and letter history', guest: 'This browser only', account: 'Saved to your account, on any device' },
];

const TITLE_ID = 'pricing-signup-title';

/**
 * Signed-out nudge under the plan cards: what a free account adds over
 * guest use. Copy states allowances only, never compliance or legal outcomes.
 */
export function SignUpIncentive() {
  return (
    <Box component="section" aria-labelledby={TITLE_ID} sx={{ mb: publicSectionGap }}>
      <BezelCard
        sx={{
          display: 'grid',
          gap: { xs: 3, md: 5 },
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 5fr) minmax(0, 7fr)' },
          alignItems: 'center',
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <Typography variant="overline" color="text.secondary" component="p">
            {USER_TIERS.basic.name} account
          </Typography>
          <Typography id={TITLE_ID} variant="h4" component="h2" sx={{ letterSpacing: '-0.01em' }}>
            Get more out of Univia for free
          </Typography>
          <Typography variant="body1" color="text.secondary">
            You can try an audit and a letter analysis without signing up. A free account removes the weekly cap on
            audits and keeps your results in one place. No card required.
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mt: 1 }}>
            <ArrowButton component={RouterLink} to={ROUTE_PATHS.SIGN_UP} size="large">
              Create a free account
            </ArrowButton>
            <ArrowButton component={RouterLink} to={ROUTE_PATHS.SIGN_IN} variant="outlined" size="large">
              Sign in
            </ArrowButton>
          </Box>
        </Box>

        <Box
          component="table"
          sx={{
            width: '100%',
            borderCollapse: 'collapse',
            fontVariantNumeric: 'tabular-nums',
            '& th, & td': {
              textAlign: 'left',
              verticalAlign: 'top',
              py: 1.5,
              px: { xs: 1, sm: 1.5 },
              borderBottom: '1px solid',
              borderColor: 'divider',
            },
            '& tbody tr:last-of-type th, & tbody tr:last-of-type td': { borderBottom: 0 },
            '& th:first-of-type': { pl: 0 },
            '& td:last-of-type, & thead th:last-of-type': { pr: 0 },
          }}
        >
          <Box component="caption" sx={srOnly}>
            Guest use compared with a free account
          </Box>
          <thead>
            <tr>
              <Box component="th" scope="col">
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Feature
                </Typography>
              </Box>
              <Box component="th" scope="col">
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Guest
                </Typography>
              </Box>
              <Box component="th" scope="col">
                <Typography variant="caption" color="primary" sx={{ fontWeight: 700 }}>
                  Free account
                </Typography>
              </Box>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.label}>
                <Box component="th" scope="row">
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {row.label}
                  </Typography>
                </Box>
                <td>
                  <Typography variant="body2" color="text.secondary">
                    {row.guest}
                  </Typography>
                </td>
                <td>
                  <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                    <Box aria-hidden="true" sx={{ color: 'success.main', display: 'flex', mt: '1px', fontSize: '1.125rem' }}>
                      <Icon name="check_circle" />
                    </Box>
                    <Typography variant="body2">{row.account}</Typography>
                  </Box>
                </td>
              </tr>
            ))}
          </tbody>
        </Box>
      </BezelCard>
    </Box>
  );
}

export default SignUpIncentive;
