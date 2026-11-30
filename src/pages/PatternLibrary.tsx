import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { TonePill } from '../components/ui/TonePill/TonePill';
import { PatternIndexPanel } from '../components/patternLibrary/PatternIndex/PatternIndexPanel';
import { FoundationsSection } from '../components/patternLibrary/sections/FoundationsSection';
import { SurfacesSection } from '../components/patternLibrary/sections/SurfacesSection';
import { ActionsSection } from '../components/patternLibrary/sections/ActionsSection';
import { FormsSection } from '../components/patternLibrary/sections/FormsSection';
import { StatusSection } from '../components/patternLibrary/sections/StatusSection';
import { DataSection } from '../components/patternLibrary/sections/DataSection';
import { MonitorSection } from '../components/patternLibrary/sections/MonitorSection';
import { UsageSection } from '../components/patternLibrary/sections/UsageSection';
import { normalizeAppVersion } from '../config/appVersion';
import packageJson from '../../package.json';

/** Same source as the footer: the latest release tag, injected at build time. */
const appVersion = normalizeAppVersion(import.meta.env.VITE_APP_VERSION, packageJson.version);

/**
 * Living reference for Univia's UI. Orchestration only: the catalog, index and
 * sections live in src/components/patternLibrary (see its SPEC.md).
 */
export default function PatternLibrary() {
  return (
    <PageCanvas maxWidth="xl">
      <Box data-testid="pattern-library-header">
        <PageHeader
          eyebrow="Design system"
          title="Pattern Library"
          description="Every shipped component and token, rendered live. Use the index to jump to a pattern or search by name."
        />
        <Stack direction="row" gap={1.5} alignItems="center" flexWrap="wrap" sx={{ mt: -3, mb: { xs: 4, md: 6 } }}>
          <TonePill variant="outline">Version {appVersion}</TonePill>
          <Typography variant="caption" color="text.secondary">
            Matches the release shown in the footer
          </Typography>
        </Stack>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '220px minmax(0, 1fr)', lg: '240px minmax(0, 1fr)' },
          gap: { xs: 4, md: 5, lg: 6 },
          alignItems: 'start',
        }}
      >
        <PatternIndexPanel />
        <Stack gap={{ xs: 8, md: 10 }} sx={{ minWidth: 0 }}>
          <FoundationsSection />
          <SurfacesSection />
          <ActionsSection />
          <FormsSection />
          <StatusSection />
          <DataSection />
          <MonitorSection />
          <UsageSection />
        </Stack>
      </Box>
    </PageCanvas>
  );
}
