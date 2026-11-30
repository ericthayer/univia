import { Link as RouterLink, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { ArrowButton } from '../components/ui/ArrowButton/ArrowButton';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { StatusPanel } from '../components/ui/StatusPanel/StatusPanel';
import { usePrivatePageMeta } from '../hooks/usePrivatePageMeta';
import { ROUTE_PATHS } from '../config/navigation';

/** Catch-all route for paths that match nothing. Kept out of search indexes. */
export default function NotFound() {
  const { pathname } = useLocation();
  usePrivatePageMeta();

  return (
    <PageCanvas>
      <StatusPanel
        variant="not-found"
        eyebrow="Error 404"
        title="This page wandered off"
        description={
          <>
            We scanned every route and came up empty for{' '}
            <Box
              component="code"
              sx={{
                px: 0.75,
                py: 0.25,
                borderRadius: 1,
                bgcolor: 'action.hover',
                color: 'text.primary',
                fontSize: '0.875em',
                overflowWrap: 'anywhere',
              }}
            >
              {pathname}
            </Box>
            . The link may be out of date, or the address has a typo.
          </>
        }
        actions={
          <>
            <ArrowButton component={RouterLink} to={ROUTE_PATHS.DASHBOARD} size="large">
              Go to dashboard
            </ArrowButton>
            <Button component={RouterLink} to={ROUTE_PATHS.HELP} variant="outlined" size="large">
              Visit Help Center
            </Button>
          </>
        }
      />
    </PageCanvas>
  );
}
