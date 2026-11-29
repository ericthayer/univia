import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { TonePill } from '../../ui/TonePill/TonePill';
import { PatternEntry } from '../PatternEntry/PatternEntry';
import { PatternSection } from '../PatternSection/PatternSection';

export function StatusSection() {
  return (
    <PatternSection id="status">
      <PatternEntry
        id="tone-pill"
        guidance="Tonal is the default. Outline is lowest emphasis, solid the highest and stays monochrome."
      >
        <BezelCard sx={{ gap: 2 }}>
          <Typography variant="eyebrow" component="p">Tonal</Typography>
          <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
            <TonePill tone="success" dot>Completed</TonePill>
            <TonePill tone="info" dot>Scanning</TonePill>
            <TonePill tone="warning" dot>Reopened</TonePill>
            <TonePill tone="error" dot>Failed</TonePill>
            <TonePill dot>Waiting</TonePill>
          </Stack>
          <Typography variant="eyebrow" component="p">Outline and solid</Typography>
          <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
            <TonePill variant="outline">Free</TonePill>
            <TonePill variant="outline">You</TonePill>
            <TonePill variant="solid">Monitor</TonePill>
          </Stack>
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="chips" guidance="Chips stay pill-shaped; use TonePill, not a colored Chip, for status.">
        <BezelCard>
          <Stack direction="row" gap={1.5} flexWrap="wrap">
            <Chip label="Default" data-testid="chip-default" />
            <Chip label="Outlined" variant="outlined" data-testid="chip-outlined" />
            <Chip label="Selected" color="primary" data-testid="chip-primary" />
            <Chip label="WCAG 2.2" onDelete={() => undefined} data-testid="chip-deletable" />
            <Chip label="Admin" avatar={<Avatar>A</Avatar>} data-testid="chip-avatar" />
          </Stack>
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="alerts" guidance="Announce async results politely; keep the copy to one action.">
        <Stack gap={2}>
          <Alert severity="success" data-testid="alert-success">Scan complete. 2 issues resolved.</Alert>
          <Alert severity="info" data-testid="alert-info">Your first scan is queued. Results appear here when it finishes.</Alert>
          <Alert severity="warning" data-testid="alert-warning">You have used 4 of 5 letter analyses this month.</Alert>
          <Alert severity="error" data-testid="alert-error">We could not reach this site. Check the address and try again.</Alert>
        </Stack>
      </PatternEntry>

      <PatternEntry id="progress">
        <BezelCard sx={{ gap: 2 }}>
          <Typography variant="eyebrow" component="p" id="pattern-progress-determinate">Determinate</Typography>
          <LinearProgress
            variant="determinate"
            value={60}
            aria-labelledby="pattern-progress-determinate"
            data-testid="progress-linear-determinate"
          />
          <Typography variant="eyebrow" component="p" id="pattern-progress-indeterminate">Indeterminate</Typography>
          <LinearProgress aria-labelledby="pattern-progress-indeterminate" data-testid="progress-linear-indeterminate" />
        </BezelCard>
      </PatternEntry>
    </PatternSection>
  );
}

export default StatusSection;
