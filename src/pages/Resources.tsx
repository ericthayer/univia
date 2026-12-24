import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import { Link as RouterLink } from 'react-router-dom';
import Typography from '@mui/material/Typography';
import { REFERENCE_GROUPS, SITUATION_PATHS } from '../config/resourceLinks';
import { ROUTE_PATHS } from '../config/navigation';
import { publicSectionGap } from '../theme/tokens';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { SectionHeader } from '../components/ui/SectionHeader/SectionHeader';
import { SituationCard } from '../components/resources/SituationCard/SituationCard';
import { ReferenceLinkCard } from '../components/resources/ReferenceLinkCard/ReferenceLinkCard';
import { ResourceDirectory } from '../components/resources/ResourceDirectory/ResourceDirectory';
import { CardGrid } from '../components/ui/CardGrid/CardGrid';

const SECTION_GAP = { mb: publicSectionGap } as const;

export default function Resources() {
  return (
    <PageCanvas publicPage>
      <PageHeader
        eyebrow="Directory"
        title="Professional Resources"
        description={
          <>
            Find the right help for where you are:
            <br />
            legal counsel, remediation, or an independent audit.
          </>
        }
      />

      <Box component="section" aria-labelledby="situations-title" sx={SECTION_GAP}>
        <SectionHeader id="situations-title" title="Where to start" />
        <CardGrid track="sm">
          {SITUATION_PATHS.map((path, index) => (
            <SituationCard key={path.id} path={path} reveal={index} />
          ))}
        </CardGrid>
      </Box>

      <Box component="section" aria-labelledby="references-title" sx={SECTION_GAP}>
        <SectionHeader id="references-title" title="Trusted references" />
        {REFERENCE_GROUPS.map((group) => (
          <Box key={group.id} sx={{ '& + &': { mt: { xs: 3, md: 4 } } }}>
            <Typography id={`references-${group.id}`} variant="eyebrow" component="h3" sx={{ display: 'block', mb: 1.5 }}>
              {group.title}
            </Typography>
            <CardGrid track="md" aria-labelledby={`references-${group.id}`}>
              {group.links.map((link, index) => (
                <ReferenceLinkCard key={link.id} link={link} reveal={index} />
              ))}
            </CardGrid>
          </Box>
        ))}
      </Box>

      <Box sx={SECTION_GAP}>
        <ResourceDirectory />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
          Are you an ADA defense attorney, accessibility auditor, developer or consultant?{' '}
          <Link component={RouterLink} to={ROUTE_PATHS.RESOURCES_APPLY}>
            Apply to be listed
          </Link>
          . Listings are free.
        </Typography>
      </Box>

      <Typography component="p" variant="caption" color="text.secondary" sx={{ maxWidth: '72ch', lineHeight: 1.6 }}>
        Listings and links are provided for information and are not endorsements. Univia is not a law firm and does not
        provide legal advice; consult a licensed attorney about any demand letter or lawsuit.
      </Typography>
    </PageCanvas>
  );
}
