import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { ArrowButton } from '../ArrowButton/ArrowButton';
import Icon from '../Icon';
import { PageCanvas } from '../PageCanvas/PageCanvas';
import { StatusPanel } from '../StatusPanel/StatusPanel';
import { isChunkLoadError } from './isChunkLoadError';

export interface RouteErrorFallbackProps {
  error: Error;
  onRetry: () => void;
}

/** Full-page message shown when a route throws during render or fails to load. */
export function RouteErrorFallback({ error, onRetry }: RouteErrorFallbackProps) {
  const reload = () => window.location.reload();
  // Plain anchor: the router may be the thing that broke.
  const home = (
    <Button variant="outlined" size="large" href="/">
      Go to dashboard
    </Button>
  );

  if (isChunkLoadError(error)) {
    return (
      <PageCanvas>
        <StatusPanel
          focusOnMount
          variant="update"
          eyebrow="Update available"
          title="Univia was just updated"
          description="A newer version was released while this tab was open. Reload to pick it up. Nothing you saved is affected."
          actions={
            <>
              <ArrowButton size="large" onClick={reload}>
                Reload page
              </ArrowButton>
              {home}
            </>
          }
        />
      </PageCanvas>
    );
  }

  return (
    <PageCanvas>
      <StatusPanel
        focusOnMount
        variant="error"
        eyebrow="Something went wrong"
        title="This screen hit a snag"
        description="An unexpected error stopped this page from loading. Your saved audits and letters are safe. Try again, or head back to the dashboard."
        actions={
          <>
            <Button variant="contained" size="large" startIcon={<Icon name="refresh" />} onClick={onRetry}>
              Try again
            </Button>
            {home}
          </>
        }
      >
        {import.meta.env.DEV && (
          <Box
            component="details"
            sx={{ mt: 3, width: '100%', textAlign: 'start', color: 'text.secondary', '& summary': { cursor: 'pointer' } }}
          >
            <Typography component="summary" variant="body2">
              Technical details
            </Typography>
            <Box component="pre" sx={{ mt: 1, p: 2, borderRadius: 2, bgcolor: 'action.hover', overflowX: 'auto', fontSize: 12 }}>
              {error.stack ?? error.message}
            </Box>
          </Box>
        )}
      </StatusPanel>
    </PageCanvas>
  );
}

export default RouteErrorFallback;
