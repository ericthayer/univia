import { describe, expect, it } from 'vitest';
import { capOutput, jsonText, MAX_OUTPUT_CHARS, paginate, truncate } from './toolOutput';

const numbers = Array.from({ length: 25 }, (_, index) => index + 1);

describe('paginate', () => {
  it('returns the first page with total_count and next_page', () => {
    expect(paginate(numbers, 1, 10)).toEqual({
      items: numbers.slice(0, 10),
      total_count: 25,
      page: 1,
      page_size: 10,
      next_page: 2,
    });
  });

  it('returns next_page null on the last page', () => {
    const last = paginate(numbers, 3, 10);
    expect(last.items).toEqual([21, 22, 23, 24, 25]);
    expect(last.next_page).toBeNull();
  });

  it('returns an empty page past the end', () => {
    expect(paginate(numbers, 9, 10)).toMatchObject({ items: [], total_count: 25, next_page: null });
  });

  it('clamps invalid page and page size values', () => {
    expect(paginate(numbers, 0, 0)).toMatchObject({ items: [1], page: 1, page_size: 1, next_page: 2 });
  });

  it('handles an empty list', () => {
    expect(paginate([], 1, 10)).toEqual({ items: [], total_count: 0, page: 1, page_size: 10, next_page: null });
  });
});

describe('truncate', () => {
  it('leaves short text alone', () => {
    expect(truncate('short', 10)).toBe('short');
  });

  it('cuts long text to the limit with an ellipsis', () => {
    const cut = truncate('a'.repeat(20), 10);
    expect(cut).toHaveLength(10);
    expect(cut.endsWith('…')).toBe(true);
  });
});

describe('capOutput', () => {
  it('returns small results unchanged', () => {
    const value = { items: [1, 2], total_count: 2 };
    expect(capOutput(value)).toBe(value);
  });

  it(`keeps a large list within ${MAX_OUTPUT_CHARS} characters by dropping items`, () => {
    const items = Array.from({ length: 200 }, (_, index) => ({ id: index, help: `Finding number ${index} with some detail` }));
    const capped = capOutput({ ...paginate(items, 1, 200) });
    expect(jsonText(capped).length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS);
    expect(capped).toMatchObject({ truncated: true, total_count: 200 });
    expect((capped as { items: unknown[] }).items.length).toBeGreaterThan(0);
  });

  it('truncates long strings when dropping items is not enough', () => {
    const capped = capOutput({ items: [{ text: 'x'.repeat(5000) }] });
    expect(jsonText(capped).length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS);
    expect(capped).toMatchObject({ truncated: true });
  });

  it('falls back to a short notice when nothing else fits', () => {
    const huge = Object.fromEntries(Array.from({ length: 300 }, (_, index) => [`key_${index}`, 'value']));
    const capped = capOutput(huge);
    expect(capped).toMatchObject({ truncated: true });
    expect(jsonText(capped).length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS);
  });
});
