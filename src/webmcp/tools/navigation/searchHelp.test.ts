import { describe, expect, it } from 'vitest';
import { checkToolBudget } from '../../lib/budgets';
import { jsonText, MAX_OUTPUT_CHARS } from '../../lib/toolOutput';
import { searchHelp, searchHelpContent, searchHelpTool, type SearchHelpResult } from './searchHelp';

describe('search_help', () => {
  it('stays within the tool budgets', () => {
    expect(checkToolBudget(searchHelpTool)).toEqual([]);
    expect(searchHelpTool.annotations).toEqual({ readOnlyHint: true });
  });

  it('ranks title matches first and ignores case', () => {
    const results = searchHelpContent('COLOR CONTRAST');
    expect(results[0]).toMatchObject({ title: 'color contrast', kind: 'topic' });
    expect(results.map((r) => r.title)).toContain('Meeting color contrast requirements');
  });

  it('ranks an exact title above a title that only contains the phrase', () => {
    const titles = searchHelpContent('demand letters').map((r) => r.title);
    expect(titles.indexOf('Demand letters')).toBeLessThan(titles.indexOf('demand letters'));
    expect(titles[0]).toBe('Demand letters');
  });

  it('matches descriptions and links to the nearest page', () => {
    const results = searchHelpContent('PDF reports');
    expect(results[0]).toMatchObject({ title: 'Export Reports', kind: 'tip', link: '/help' });
    expect(searchHelpContent('Demand letters')[0].link).toBe('/letters');
    expect(searchHelpContent('Quick Audit')[0].link).toBe('/audit');
  });

  it('scores partial word overlap and keeps source order on ties', () => {
    const results = searchHelpContent('how do I test with screen readers');
    expect(results[0].title).toBe('Testing with screen readers');
  });

  it('returns an empty page plus a suggestion when nothing matches', () => {
    const result = searchHelp({ query: 'zzqx nothing' }) as SearchHelpResult;
    expect(result.items).toEqual([]);
    expect(result.total_count).toBe(0);
    expect(result.suggestion).toMatch(/navigate_to_page\(\{ destination: "help" \}\)/);
  });

  it('paginates and caps page_size at 10', () => {
    const first = searchHelp({ query: 'accessibility', page_size: 2 }) as SearchHelpResult;
    expect(first.items).toHaveLength(2);
    expect(first.page_size).toBe(2);
    expect(first.next_page).toBe(2);
    const second = searchHelp({ query: 'accessibility', page: 2, page_size: 2 }) as SearchHelpResult;
    expect(second.items[0]).not.toEqual(first.items[0]);
    expect((searchHelp({ query: 'accessibility', page_size: 50 }) as SearchHelpResult).page_size).toBe(10);
  });

  it('keeps every result page within the output budget', () => {
    for (const query of ['accessibility', 'te', 'audit', 'wcag']) {
      expect(jsonText(searchHelp({ query })).length).toBeLessThanOrEqual(MAX_OUTPUT_CHARS);
    }
  });
});
