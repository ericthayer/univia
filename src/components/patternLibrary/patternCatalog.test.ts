import { describe, expect, it } from 'vitest';
import { PATTERN_ENTRY_COUNT, PATTERN_GROUPS, filterCatalog, patternEntry } from './patternCatalog';

describe('patternCatalog', () => {
  it('has unique ids across groups and entries', () => {
    const ids = PATTERN_GROUPS.flatMap((group) => [group.id, ...group.entries.map((entry) => entry.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PATTERN_ENTRY_COUNT).toBe(ids.length - PATTERN_GROUPS.length);
  });

  it('returns everything for an empty query', () => {
    expect(filterCatalog('  ')).toHaveLength(PATTERN_GROUPS.length);
  });

  it('matches keywords and requires every word', () => {
    const result = filterCatalog('delete');
    expect(result.flatMap((group) => group.entries.map((entry) => entry.id))).toEqual(['destructive-buttons']);
    expect(filterCatalog('score bar')[0].entries.map((entry) => entry.id)).toEqual(['score-bar']);
    expect(filterCatalog('zzz')).toEqual([]);
  });

  it('keeps a whole group when its title matches', () => {
    const [monitor] = filterCatalog('Monitor');
    expect(monitor.id).toBe('monitor');
    expect(monitor.entries).toHaveLength(PATTERN_GROUPS.find((group) => group.id === 'monitor')?.entries.length ?? -1);
  });

  it('throws on an unknown entry id', () => {
    expect(() => patternEntry('nope')).toThrow(/Unknown pattern entry/);
  });
});
