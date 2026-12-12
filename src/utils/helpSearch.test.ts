import { describe, expect, it } from 'vitest';
import { HELP_ARTICLES, type HelpArticle } from '../config/helpArticles';
import { searchHelpArticles } from './helpSearch';

const article = (id: string, title: string, extra: Partial<HelpArticle> = {}): HelpArticle => ({
  id,
  title,
  categoryId: 'resources',
  summary: '',
  keywords: [],
  sections: [],
  ...extra,
});

describe('searchHelpArticles', () => {
  it('returns nothing for a blank query', () => {
    expect(searchHelpArticles(HELP_ARTICLES, '   ')).toEqual([]);
  });

  it('ranks a title match above a body match', () => {
    const articles = [
      article('body', 'Other', {
        sections: [{ paragraphs: ['Contrast matters.'] }],
      }),
      article('title', 'Contrast basics'),
    ];
    expect(searchHelpArticles(articles, 'contrast').map((a) => a.id)).toEqual(['title', 'body']);
  });

  it('requires every term', () => {
    const articles = [article('a', 'Keyboard testing'), article('b', 'Screen reader testing')];
    expect(searchHelpArticles(articles, 'screen testing').map((a) => a.id)).toEqual(['b']);
  });

  it('ignores case, accents and punctuation', () => {
    const articles = [article('a', 'Colour contrast')];
    expect(searchHelpArticles(articles, 'COLOUR-Contrâst').map((a) => a.id)).toEqual(['a']);
  });

  it('ignores sentence punctuation but keeps ratios', () => {
    const articles = [article('a', 'Contrast basics', { sections: [{ paragraphs: ['Use 4.5:1 for body text.'] }] })];
    expect(searchHelpArticles(articles, 'contrast.').map((a) => a.id)).toEqual(['a']);
    expect(searchHelpArticles(articles, 'contrast:').map((a) => a.id)).toEqual(['a']);
    expect(searchHelpArticles(articles, '4.5:1').map((a) => a.id)).toEqual(['a']);
  });

  it('matches keywords that are not in the text', () => {
    expect(searchHelpArticles(HELP_ARTICLES, 'voiceover').map((a) => a.id)).toEqual(['screen-readers']);
  });

  it('finds an article for every common topic', () => {
    for (const topic of [
      'WCAG compliance',
      'demand letters',
      'accessibility testing',
      'color contrast',
      'keyboard navigation',
      'screen readers',
    ]) {
      expect(searchHelpArticles(HELP_ARTICLES, topic).length, topic).toBeGreaterThan(0);
    }
  });
});

describe('help content', () => {
  it('gives every category at least two articles and unique ids', () => {
    const ids = HELP_ARTICLES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const category of [
      'getting-started',
      'running-audits',
      'compliance',
      'demand-letters',
      'remediation',
      'resources',
    ]) {
      expect(HELP_ARTICLES.filter((a) => a.categoryId === category).length, category).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('featured articles', () => {
  it('each point at a real article with the same title', async () => {
    const { FEATURED_ARTICLES } = await import('../config/helpContent');
    for (const featured of FEATURED_ARTICLES) {
      expect(HELP_ARTICLES.find((a) => a.id === featured.id)?.title).toBe(featured.title);
    }
  });
});
