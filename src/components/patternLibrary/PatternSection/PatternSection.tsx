import { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { ANCHOR_OFFSET, PATTERN_GROUPS } from '../patternCatalog';

export interface PatternSectionProps {
  /** Catalog group id. */
  id: string;
  children: ReactNode;
}

/** A catalog group: `section` with an `h2`, its description, then its entries. */
export function PatternSection({ id, children }: PatternSectionProps) {
  const group = PATTERN_GROUPS.find((candidate) => candidate.id === id);
  if (!group) throw new Error(`Unknown pattern group: ${id}`);
  const headingId = `${id}-group-title`;

  return (
    <Box
      component="section"
      id={id}
      aria-labelledby={headingId}
      tabIndex={-1}
      data-testid={`${id}-section`}
      sx={{ scrollMarginTop: ANCHOR_OFFSET, minWidth: 0, '&:focus': { outline: 'none' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: 8, borderRadius: 1 } }}
    >
      <Box sx={{ pb: 2, mb: 4, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography id={headingId} variant="h4" component="h2" sx={{ letterSpacing: '-0.02em' }}>
          {group.title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1, maxWidth: '72ch' }}>
          {group.description}
        </Typography>
      </Box>
      <Stack gap={6}>{children}</Stack>
    </Box>
  );
}

export default PatternSection;
