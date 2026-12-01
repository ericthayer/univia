import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { PatternEntry } from '../PatternEntry/PatternEntry';
import { PatternSection } from '../PatternSection/PatternSection';

const GUIDELINES = [
  {
    title: 'Use the real component',
    body: 'Every example on this page renders the shipped component with no overrides. If it looks wrong here, it looks wrong in the app.',
  },
  {
    title: 'Visual regression',
    body: 'Each pattern is an article whose id and data-testid match its anchor (for example #destructive-buttons), so Playwright can screenshot one pattern at a time.',
  },
  {
    title: 'Specs live next to code',
    body: 'Component decisions are in each folder’s SPEC.md; the card system and score rules are in docs/specs/ui-refresh/SPEC.md.',
  },
  {
    title: 'Adding a pattern',
    body: 'Add an entry to patternCatalog.ts, then render it with PatternEntry in its group’s section file. The index and search pick it up automatically.',
  },
];

export function UsageSection() {
  return (
    <PatternSection id="usage">
      <PatternEntry id="guidelines">
        <BezelCard>
          <Box component="dl" sx={{ m: 0, display: 'grid', gap: 2.5 }}>
            {GUIDELINES.map((item) => (
              <div key={item.title}>
                <Typography component="dt" variant="subtitle2">{item.title}</Typography>
                <Typography component="dd" variant="body2" color="text.secondary" sx={{ m: 0, mt: 0.5, maxWidth: '72ch' }}>
                  {item.body}
                </Typography>
              </div>
            ))}
          </Box>
        </BezelCard>
      </PatternEntry>
    </PatternSection>
  );
}

export default UsageSection;
