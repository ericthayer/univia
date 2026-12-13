import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import Icon from '../../ui/Icon';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { CardGrid } from '../../ui/CardGrid/CardGrid';
import { EmptyState } from '../../ui/EmptyState/EmptyState';
import { MetricTile } from '../../ui/MetricTile/MetricTile';
import { SectionHeader } from '../../ui/SectionHeader/SectionHeader';
import { TonePill } from '../../ui/TonePill/TonePill';
import { PatternEntry } from '../PatternEntry/PatternEntry';
import { PatternSection } from '../PatternSection/PatternSection';
import { equalHeightGrid } from './equalHeightGrid';

export function SurfacesSection() {
  return (
    <PatternSection id="surfaces">
      <PatternEntry
        id="bezel-card"
        guidance="Add interactive for clickable cards. State goes bottom-right as a status pill or as a tinted icon, never as an edge line."
      >
        <Grid container spacing={3} sx={equalHeightGrid}>
          <Grid size={{ xs: 12, md: 4 }}>
            <BezelCard sx={{ height: '100%' }}>
              <Typography variant="subtitle1" component="p" sx={{ fontWeight: 600 }}>Rest</Typography>
              <Typography variant="body2" color="text.secondary">Default surface.</Typography>
            </BezelCard>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <BezelCard interactive sx={{ height: '100%' }}>
              <Typography variant="subtitle1" component="p" sx={{ fontWeight: 600 }}>Interactive</Typography>
              <Typography variant="body2" color="text.secondary">Lifts 2px on hover, settles on press.</Typography>
            </BezelCard>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <BezelCard sx={{ height: '100%', gap: 1 }}>
              <Typography variant="subtitle1" component="p" sx={{ fontWeight: 600 }}>With state</Typography>
              <Typography variant="body2" color="text.secondary">Status pill sits bottom-right.</Typography>
              <Box sx={{ mt: 'auto', pt: 1, alignSelf: 'flex-end' }}>
                <TonePill tone="success" dot>Passing</TonePill>
              </Box>
            </BezelCard>
          </Grid>
        </Grid>
      </PatternEntry>

      <PatternEntry
        id="card-grid"
        guidance="Use CardGrid for every grid of cards. Columns follow the grid's own width, cards in a row share its height, and a short last row stretches to fill. Pick the track for the narrowest a card can get; cap with maxColumns."
      >
        <CardGrid track="sm">
          {['Analyze Letter', 'Run Site Audit', 'Open Checklist', 'Monitor a site', 'Find Resources'].map((title, index) => (
            <BezelCard key={title} reveal={index}>
              <Typography variant="subtitle1" component="p" sx={{ fontWeight: 600 }}>{title}</Typography>
              <Typography variant="body2" color="text.secondary">Card {index + 1} of 5.</Typography>
            </BezelCard>
          ))}
        </CardGrid>
      </PatternEntry>

      <PatternEntry id="metric-tile" guidance="Tone follows meaning: success for good, error only when the count is non-zero. The tinted icon and status pill carry state.">
        <Grid container spacing={3} sx={equalHeightGrid}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <MetricTile label="Total Audits" value={22} support="Audits completed" icon={<Icon name="assessment" />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <MetricTile label="Avg Accessibility" value="94%" support="Across all audits" tone="success" status="Good" icon={<Icon name="accessibility_new" />} />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <MetricTile label="Open Issues" value={3} support="On monitored pages" tone="error" status="Needs work" icon={<Icon name="warning" />} />
          </Grid>
        </Grid>
      </PatternEntry>

      <PatternEntry id="section-header" guidance="Use dense inside a card.">
        <BezelCard>
          <SectionHeader
            title="Recent Audits"
            meta="12"
            component="h3"
            dense
            action={<Button variant="text" size="small">View all</Button>}
          />
          <Typography variant="body2" color="text.secondary">Section content.</Typography>
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="empty-state" guidance="Never just say there is nothing here.">
        <BezelCard>
          <EmptyState
            compact
            icon="history"
            title="No Audit History"
            description="Run your first audit to start building your history."
            action={<ArrowButton>Run Audit</ArrowButton>}
          />
        </BezelCard>
      </PatternEntry>
    </PatternSection>
  );
}

export default SurfacesSection;
