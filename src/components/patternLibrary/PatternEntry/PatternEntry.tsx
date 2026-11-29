import { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { ANCHOR_OFFSET, patternEntry } from '../patternCatalog';

export interface PatternEntryProps {
  /** Catalog id; also the anchor target and `data-testid`. */
  id: string;
  /** Extra guidance below the catalog summary. */
  guidance?: ReactNode;
  children: ReactNode;
}

/**
 * One documented pattern: `h3` title, summary, guidance, then the live example.
 * The article is the anchor target, so `#id` links land on its heading.
 */
export function PatternEntry({ id, guidance, children }: PatternEntryProps) {
  const entry = patternEntry(id);
  const headingId = `${id}-title`;

  return (
    <Box
      component="article"
      id={id}
      aria-labelledby={headingId}
      tabIndex={-1}
      data-testid={id}
      data-pattern-entry
      sx={{ scrollMarginTop: ANCHOR_OFFSET, minWidth: 0, '&:focus': { outline: 'none' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: 8, borderRadius: 1 } }}
    >
      <Typography id={headingId} variant="h6" component="h3" sx={{ letterSpacing: '-0.01em' }}>
        {entry.title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2, maxWidth: '72ch' }}>
        {entry.summary}
        {guidance && <> {guidance}</>}
      </Typography>
      {children}
    </Box>
  );
}

export default PatternEntry;
