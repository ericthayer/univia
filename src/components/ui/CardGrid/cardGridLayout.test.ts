import { describe, expect, it } from 'vitest';
import { balancedColumns, cardGridSteps, lastRow, widthForColumns } from './cardGridLayout';

describe('balancedColumns', () => {
  it.each([
    // [cards, columns that fit, expected]
    [1, 3, 1],
    [2, 3, 2],
    [3, 3, 3],
    [3, 2, 2], // 2 + 1, the lone card stretches across
    [4, 3, 2], // 2 × 2 instead of 3 + 1
    [5, 3, 3], // 3 + 2
    [6, 4, 3], // 3 × 2 instead of 4 + 2
    [7, 4, 4], // 4 + 3
    [5, 4, 3], // 3 + 2 instead of 4 + 1
    [8, 4, 4],
    [9, 4, 3],
    [10, 9, 4], // never more than four
  ])('%i cards with room for %i use %i columns', (count, fit, expected) => {
    expect(balancedColumns(count, fit)).toBe(expected);
  });

  it('uses one column when nothing else fits', () => {
    expect(balancedColumns(5, 1)).toBe(1);
    expect(balancedColumns(0, 3)).toBe(1);
  });
});

describe('lastRow', () => {
  it('stretches a short last row across the 12 base tracks', () => {
    expect(lastRow(5, 3)).toEqual({ items: 2, span: 6 });
    expect(lastRow(3, 2)).toEqual({ items: 1, span: 12 });
    expect(lastRow(7, 4)).toEqual({ items: 3, span: 4 });
  });

  it('is empty when rows are full', () => {
    expect(lastRow(6, 3)).toEqual({ items: 0, span: 0 });
  });
});

describe('cardGridSteps', () => {
  it('adds a step at each width where another column fits', () => {
    expect(widthForColumns(3, 18, 1.5)).toBe(57);
    expect(cardGridSteps(9, 18, 1.5, 3)).toEqual([
      { minWidthRem: 0, columns: 1 },
      { minWidthRem: 37.5, columns: 2 },
      { minWidthRem: 57, columns: 3 },
    ]);
  });

  it('merges widths where balancing keeps the same column count', () => {
    // 4 cards: 3 would fit at 57rem, but 2 × 2 stays.
    expect(cardGridSteps(4, 18, 1.5, 3)).toEqual([
      { minWidthRem: 0, columns: 1 },
      { minWidthRem: 37.5, columns: 2 },
    ]);
  });

  it('caps columns at maxColumns', () => {
    expect(cardGridSteps(8, 15, 1.5, 2).map((step) => step.columns)).toEqual([1, 2]);
  });
});
