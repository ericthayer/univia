import { useState, type ReactNode } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Icon from '../../ui/Icon';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { PatternEntry } from '../PatternEntry/PatternEntry';
import { PatternSection } from '../PatternSection/PatternSection';
import { equalHeightGrid } from './equalHeightGrid';

const row = { direction: 'row', gap: 2, flexWrap: 'wrap', alignItems: 'center' } as const;

function Demo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <BezelCard sx={{ height: '100%', gap: 2 }}>
      <Typography variant="eyebrow" component="p">{label}</Typography>
      <Stack {...row}>{children}</Stack>
    </BezelCard>
  );
}

export function ActionsSection() {
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <PatternSection id="actions">
      <PatternEntry id="buttons" guidance="One contained button per view; outlined for secondary, text for tertiary links.">
        <Grid container spacing={3} sx={equalHeightGrid}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Demo label="Variants">
              <Button variant="contained" data-testid="button-contained">Contained</Button>
              <Button variant="outlined" data-testid="button-outlined">Outlined</Button>
              <Button variant="text" data-testid="button-text">Text</Button>
            </Demo>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Demo label="Sizes (48px on phones)">
              <Button variant="contained" size="small" data-testid="button-small">Small</Button>
              <Button variant="contained" size="medium" data-testid="button-medium">Medium</Button>
              <Button variant="contained" size="large" data-testid="button-large">Large</Button>
            </Demo>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Demo label="States">
              <Button variant="contained" data-testid="button-default">Default</Button>
              <Button variant="contained" disabled data-testid="button-disabled">Disabled</Button>
              <Button variant="outlined" startIcon={<Icon name="file_download" aria-hidden />} data-testid="button-icon">
                Download
              </Button>
            </Demo>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Demo label="Semantic colors">
              <Button variant="contained" color="primary" data-testid="button-primary">Primary</Button>
              <Button variant="contained" color="secondary" data-testid="button-secondary">Secondary</Button>
              <Button variant="contained" color="success" data-testid="button-success">Success</Button>
            </Demo>
          </Grid>
        </Grid>
      </PatternEntry>

      <PatternEntry
        id="destructive-buttons"
        guidance="The confirm button repeats the action name, and Cancel is always available."
      >
        <BezelCard sx={{ gap: 2 }}>
          <Stack {...row}>
            <Button variant="contained" color="error" data-testid="button-error" onClick={() => setConfirmOpen(true)}>
              Delete letter
            </Button>
            <Typography variant="body2" color="text.secondary">Opens the confirm step.</Typography>
          </Stack>
        </BezelCard>
        <Dialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          aria-labelledby="pattern-confirm-title"
          aria-describedby="pattern-confirm-description"
        >
          <DialogTitle id="pattern-confirm-title">Delete this letter?</DialogTitle>
          <DialogContent>
            <DialogContentText id="pattern-confirm-description">
              The letter and its analysis are removed from your account. This is a demo; nothing is deleted.
            </DialogContentText>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
            <Button onClick={() => setConfirmOpen(false)} sx={{ minHeight: 44 }}>Cancel</Button>
            <Button variant="contained" color="error" onClick={() => setConfirmOpen(false)} sx={{ minHeight: 44 }}>
              Delete letter
            </Button>
          </DialogActions>
        </Dialog>
      </PatternEntry>

      <PatternEntry id="arrow-button" guidance="The arrow sits in its own circle and nudges on hover.">
        <BezelCard>
          <Stack {...row}>
            <ArrowButton>Run Audit</ArrowButton>
            <ArrowButton variant="outlined">View report</ArrowButton>
            <ArrowButton variant="text">View all</ArrowButton>
          </Stack>
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="icon-buttons" guidance="Pair with a Tooltip and an aria-label that names the action.">
        <BezelCard>
          <Stack direction="row" gap={1}>
            {[
              ['share', 'Share report'],
              ['content_copy', 'Copy link'],
              ['file_download', 'Download PDF'],
              ['settings', 'Settings'],
            ].map(([icon, label]) => (
              <Tooltip title={label} key={icon}>
                <IconButton aria-label={label}>
                  <Icon name={icon} aria-hidden />
                </IconButton>
              </Tooltip>
            ))}
          </Stack>
        </BezelCard>
      </PatternEntry>
    </PatternSection>
  );
}

export default ActionsSection;
