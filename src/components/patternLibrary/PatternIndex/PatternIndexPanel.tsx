import { useCallback, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import Icon from '../../ui/Icon';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { controlRadius } from '../../../theme/tokens';
import { ANCHOR_OFFSET, PATTERN_ENTRY_COUNT, PATTERN_GROUPS, filterCatalog } from '../patternCatalog';
import { PatternIndex } from './PatternIndex';
import { useActiveEntry } from './useActiveEntry';

const ALL_IDS = PATTERN_GROUPS.flatMap((group) => group.entries.map((entry) => entry.id));
/** Group anchors highlight their first entry. */
const GROUP_ENTRY: Readonly<Record<string, string>> = Object.fromEntries(
  PATTERN_GROUPS.map((group) => [group.id, group.entries[0].id]),
);

/**
 * Places the index: a sticky column from `md` up, a native disclosure above
 * the content on smaller screens. One instance either way, so ids stay unique.
 */
export function PatternIndexPanel() {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'), { noSsr: true });
  const [query, setQuery] = useState('');
  const groups = useMemo(() => filterCatalog(query), [query]);
  const { activeId, pin } = useActiveEntry(ALL_IDS, GROUP_ENTRY);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const select = useCallback(
    (targetId: string, entryId: string) => {
      // Close the phone disclosure first so the jump measures the final layout.
      detailsRef.current?.removeAttribute('open');
      const target = document.getElementById(targetId);
      if (!target) return;
      // Keep React Router's history state; only the fragment changes.
      window.history.replaceState(window.history.state, '', `#${targetId}`);
      pin(entryId);
      target.scrollIntoView({ block: 'start' });
      target.focus({ preventScroll: true });
    },
    [pin],
  );

  const index = (
    <PatternIndex
      groups={groups}
      query={query}
      onQueryChange={setQuery}
      activeId={activeId}
      compact={!wide}
      onSelect={select}
    />
  );

  if (wide) {
    return (
      <Box
        component="aside"
        aria-label="Patterns"
        sx={{
          position: 'sticky',
          top: ANCHOR_OFFSET,
          maxHeight: `calc(100dvh - ${ANCHOR_OFFSET + 16}px)`,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          pr: 1,
          pb: 2,
        }}
      >
        {index}
      </Box>
    );
  }

  return (
    <BezelCard padding="none">
      <Box
        component="details"
        ref={detailsRef}
        sx={{
          '& > summary': {
            listStyle: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            minHeight: 48,
            px: 2,
            cursor: 'pointer',
            borderRadius: controlRadius,
            '&::-webkit-details-marker': { display: 'none' },
            '&:focus-visible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: 2 },
          },
          '&[open] > summary .PatternIndex-chevron': { transform: 'rotate(180deg)' },
        }}
      >
        <summary>
          <Typography variant="subtitle2" component="span">
            Browse {PATTERN_ENTRY_COUNT} patterns
          </Typography>
          <Box
            component="span"
            className="PatternIndex-chevron"
            sx={{ display: 'inline-flex', transition: 'transform 200ms ease' }}
          >
            <Icon name="expand_more" aria-hidden />
          </Box>
        </summary>
        <Box sx={{ px: 2, pb: 2, pt: 1 }}>{index}</Box>
      </Box>
    </BezelCard>
  );
}

export default PatternIndexPanel;
