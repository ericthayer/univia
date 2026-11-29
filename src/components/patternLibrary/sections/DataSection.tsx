import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import ComplianceGauge from '../../ui/ComplianceGauge';
import { AuditSummaryCard } from '../../audit/AuditSummaryCard';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { ScoreBar } from '../../ui/ScoreBar/ScoreBar';
import { ScoreStrip } from '../../ui/ScoreStrip/ScoreStrip';
import { PatternEntry } from '../PatternEntry/PatternEntry';
import { PatternSection } from '../PatternSection/PatternSection';
import { equalHeightGrid } from './equalHeightGrid';

export function DataSection() {
  return (
    <PatternSection id="data">
      <PatternEntry id="score-bar" guidance="Category is carried by the label, not the hue.">
        <BezelCard>
          <Stack gap={2.5}>
            <ScoreBar label="Accessibility" value={98} />
            <ScoreBar label="Performance" value={82} />
            <ScoreBar label="Best Practices" value={64} />
            <ScoreStrip scores={{ performance: 82, accessibility: 98, bestPractices: 64, seo: 100 }} />
          </Stack>
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="compliance-gauge">
        <Grid container spacing={3} sx={equalHeightGrid}>
          {[
            [94, 'Passing'],
            [76, 'Needs attention'],
            [42, 'At risk'],
          ].map(([score, label]) => (
            <Grid size={{ xs: 12, sm: 4 }} key={label}>
              <BezelCard sx={{ alignItems: 'center' }}>
                <ComplianceGauge score={Number(score)} label={String(label)} size={160} />
              </BezelCard>
            </Grid>
          ))}
        </Grid>
      </PatternEntry>

      <PatternEntry id="audit-summary-card">
        <Grid container spacing={3} sx={equalHeightGrid}>
          <Grid size={{ xs: 12, md: 6, lg: 4 }}>
            <AuditSummaryCard auditId="aud-8822" score={94} status="completed" issueCount={3} timestamp="Nov 23, 2026 15:52" />
          </Grid>
          <Grid size={{ xs: 12, md: 6, lg: 4 }}>
            <AuditSummaryCard auditId="aud-8823" score={0} status="in-progress" issueCount={0} timestamp="Nov 24, 2026 09:10" />
          </Grid>
        </Grid>
      </PatternEntry>
    </PatternSection>
  );
}

export default DataSection;
