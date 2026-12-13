import { Children, isValidElement, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';
import type { SystemStyleObject } from '@mui/system';
import { cardGridTokens, type CardGridTrack } from '../../../theme/tokens';
import { cardGridSteps, itemSpan, lastRow, type CardGridColumns } from './cardGridLayout';

export interface CardGridProps {
  children: ReactNode;
  /** Narrowest card width before a column drops (`cardGridTokens.track`). */
  track?: CardGridTrack;
  /** Most cards a row, 1 to 4. */
  maxColumns?: CardGridColumns;
  /** Gap in theme spacing units. */
  gap?: number;
  /** `ul` wraps each child in an `li`; `div` wraps it in a `div`. */
  component?: 'ul' | 'div';
  /** Styles for the outer container element (margins, placement). */
  sx?: SxProps<Theme>;
  /** Styles for every cell (`li`/`div`) around a card, e.g. a `:focus-within` edge. */
  itemSx?: SxProps<Theme>;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-busy'?: boolean;
  id?: string;
}

const CONTAINER_NAME = 'card-grid';
const REM_PX = 16;

/** Grid rules for one column count: every card spans a share of the 12 base tracks, a short last row stretches. */
function columnRules(count: number, columns: CardGridColumns): SystemStyleObject<Theme> {
  const tail = lastRow(count, columns);
  return {
    // `:nth-child(n)` matches every cell; it keeps this key apart from the base `& > *` rule.
    '& > :nth-child(n)': { gridColumn: `span ${itemSpan(columns)}` },
    ...(tail.items > 0 && { [`& > :nth-last-child(-n + ${tail.items})`]: { gridColumn: `span ${tail.span}` } }),
  };
}

/**
 * Shared card grid. Columns follow the grid's own width through `@container`
 * queries (with an `@media` fallback), never the viewport, so the same grid
 * works in a page, a drawer or a sidebar. Rows never end in a lone or ragged
 * card: the column count is balanced against the number of cards and a short
 * last row stretches to fill. Each card stretches to its row's height.
 */
export function CardGrid({
  children,
  track = 'md',
  maxColumns = 3,
  gap = cardGridTokens.gap,
  component = 'ul',
  sx,
  itemSx,
  id,
  ...aria
}: CardGridProps) {
  const items = Children.toArray(children).filter(isValidElement);
  const count = items.length;
  const gapRem = (gap * 8) / REM_PX;
  const steps = cardGridSteps(count, cardGridTokens.track[track], gapRem, maxColumns);
  const ItemTag = component === 'ul' ? 'li' : 'div';

  const queries: Record<string, SystemStyleObject<Theme>> = {};
  const fallback: Record<string, SystemStyleObject<Theme>> = {};
  for (const step of steps.slice(1)) {
    queries[`@container ${CONTAINER_NAME} (min-width: ${step.minWidthRem}rem)`] = columnRules(count, step.columns);
    // Browsers without container queries: approximate the container with the viewport minus page gutters.
    fallback[`@media (min-width: ${step.minWidthRem + cardGridTokens.fallbackGutterRem}rem)`] = columnRules(count, step.columns);
  }

  const gridSx: SystemStyleObject<Theme> = {
    display: 'grid',
    gridTemplateColumns: `repeat(${cardGridTokens.baseTracks}, minmax(0, 1fr))`,
    gap,
    m: 0,
    p: 0,
    listStyle: 'none',
    // Each cell is a flex column so the card inside fills the row height.
    '& > *': { display: 'flex', flexDirection: 'column', minWidth: 0 },
    '& > * > *': { flex: '1 1 auto', minWidth: 0 },
    ...columnRules(count, steps[0].columns),
    ...queries,
    ...(steps.length > 1 && { '@supports not (container-type: inline-size)': fallback }),
  };

  return (
    <Box sx={[{ containerType: 'inline-size', containerName: CONTAINER_NAME, minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Box component={component} id={id} sx={gridSx} {...aria}>
        {items.map((child) => (
          <Box component={ItemTag} key={child.key} sx={itemSx}>
            {child}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default CardGrid;
