import type { MouseEvent } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { controlRadius } from '../../../theme/tokens';
import type { PatternGroup } from '../patternCatalog';

export interface PatternIndexProps {
  /** Groups after filtering. */
  groups: readonly PatternGroup[];
  query: string;
  onQueryChange: (query: string) => void;
  activeId: string | null;
  /** Phones: touch-height rows. */
  compact?: boolean;
  /**
   * Jump to `targetId` and highlight `entryId`. Modified clicks (new tab,
   * new window) keep the browser default.
   */
  onSelect: (targetId: string, entryId: string) => void;
}

function handleLink(event: MouseEvent<HTMLAnchorElement>, select: () => void): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  select();
}

/**
 * Searchable, grouped list of anchor links into the library. Plain `#id`
 * hrefs keep every pattern deep-linkable and Cmd/Ctrl+click friendly.
 */
export function PatternIndex({ groups, query, onQueryChange, activeId, compact = false, onSelect }: PatternIndexProps) {
  const count = groups.reduce((total, group) => total + group.entries.length, 0);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <TextField
        id="pattern-search"
        type="search"
        size="small"
        label="Search patterns"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && query) {
            event.preventDefault();
            onQueryChange('');
          }
        }}
        autoComplete="off"
        fullWidth
        slotProps={{ htmlInput: { 'aria-describedby': 'pattern-search-count', spellCheck: false } }}
      />
      <Typography id="pattern-search-count" variant="caption" color="text.secondary" aria-live="polite" sx={{ mt: -1 }}>
        {count === 0 ? 'No patterns match' : `${count} ${count === 1 ? 'pattern' : 'patterns'}`}
      </Typography>

      <Box component="nav" aria-label="Pattern index" sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        {groups.map((group) => (
          <Box key={group.id}>
            <Typography
              variant="eyebrow"
              component="a"
              href={`#${group.id}`}
              onClick={(event: MouseEvent<HTMLAnchorElement>) => handleLink(event, () => onSelect(group.id, group.entries[0].id))}
              sx={{
                display: 'flex',
                alignItems: 'center',
                minHeight: compact ? 44 : 28,
                mb: 0.25,
                px: 1.5,
                borderRadius: controlRadius,
                textDecoration: 'none',
                '&:hover': { color: 'text.primary' },
                '&:focus-visible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: 1 },
              }}
            >
              {group.title}
            </Typography>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', flexDirection: 'column', gap: 0.25 }}>
              {group.entries.map((entry) => {
                const active = entry.id === activeId;
                return (
                  <li key={entry.id}>
                    <Box
                      component="a"
                      href={`#${entry.id}`}
                      aria-current={active ? 'location' : undefined}
                      onClick={(event: MouseEvent<HTMLAnchorElement>) => handleLink(event, () => onSelect(entry.id, entry.id))}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        minHeight: compact ? 44 : 34,
                        px: 1.5,
                        borderRadius: controlRadius,
                        fontSize: '0.875rem',
                        lineHeight: 1.3,
                        textDecoration: 'none',
                        color: active ? 'text.primary' : 'text.secondary',
                        fontWeight: active ? 600 : 400,
                        bgcolor: active ? 'action.selected' : 'transparent',
                        transition: 'background-color 150ms ease, color 150ms ease',
                        '&:hover': { bgcolor: active ? 'action.selected' : 'action.hover', color: 'text.primary' },
                        '&:focus-visible': { outline: '2px solid', outlineColor: 'text.primary', outlineOffset: 1 },
                      }}
                    >
                      {entry.title}
                    </Box>
                  </li>
                );
              })}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default PatternIndex;
