import { cardGridTokens } from '../../../theme/tokens';

export type CardGridColumns = 1 | 2 | 3 | 4;

/** One layout step: from `minWidthRem` of container width up, `columns` cards a row. */
export interface CardGridStep {
  /** 0 for the base (narrowest) step. */
  minWidthRem: number;
  columns: CardGridColumns;
}

const { baseTracks } = cardGridTokens;

/**
 * How many columns `count` cards should use when the width allows `fit`.
 * Fewer columns win when they avoid a lone card on the last row (4 cards in
 * 3 columns become 2 × 2) or divide the cards evenly (6 in 4 become 3 × 2).
 * The last row, if short, is stretched to fill by `lastRowSpan`.
 */
export function balancedColumns(count: number, fit: number): CardGridColumns {
  const max = Math.max(1, Math.min(fit, count, cardGridTokens.maxColumns));
  for (let columns = max; columns > 1; columns -= 1) {
    const remainder = count % columns;
    if (remainder === 0) return columns as CardGridColumns;
    // An even split one column down beats a ragged row (6 in 4 → 3 × 2).
    if (columns - 1 > 1 && count % (columns - 1) === 0) return (columns - 1) as CardGridColumns;
    // Accept a short last row only when it is at least half full; 2 columns always qualify.
    if (remainder * 2 >= columns) return columns as CardGridColumns;
  }
  return 1;
}

/** Base tracks each card spans in a full row of `columns`. */
export function itemSpan(columns: CardGridColumns): number {
  return baseTracks / columns;
}

/** Cards on the short last row, and the base tracks each spans so the row fills. 0 when rows are full. */
export function lastRow(count: number, columns: CardGridColumns): { items: number; span: number } {
  const items = count % columns;
  return items === 0 ? { items: 0, span: 0 } : { items, span: baseTracks / items };
}

/** Container width (rem) at which `columns` cards of at least `trackRem` fit with `gapRem` between them. */
export function widthForColumns(columns: number, trackRem: number, gapRem: number): number {
  return columns * trackRem + (columns - 1) * gapRem;
}

/**
 * The layout steps for `count` cards: one per column count the width can
 * reach, merged where balancing gives the same answer.
 */
export function cardGridSteps(count: number, trackRem: number, gapRem: number, maxColumns: number): CardGridStep[] {
  const cap = Math.max(1, Math.min(maxColumns, cardGridTokens.maxColumns));
  const steps: CardGridStep[] = [];
  for (let fit = 1; fit <= cap; fit += 1) {
    const columns = balancedColumns(count, fit);
    if (steps[steps.length - 1]?.columns === columns) continue;
    steps.push({ minWidthRem: fit === 1 ? 0 : widthForColumns(fit, trackRem, gapRem), columns });
  }
  return steps;
}
