import type { HelpArticle } from '../config/helpArticles';

/** Lower-case, strip accents and punctuation so "Colour-contrast" matches "colour contrast". */
function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.:]+/g, ' ')
    .trim();
}

function articleBody(article: HelpArticle): string {
  return article.sections
    .flatMap((section) => [
      section.heading ?? '',
      ...(section.paragraphs ?? []),
      ...(section.steps ?? []),
      ...(section.bullets ?? []),
    ])
    .join(' ');
}

// Field weights: a title hit outranks a keyword hit, which outranks body text.
const WEIGHTS = { title: 8, keywords: 5, summary: 3, body: 1 } as const;

/**
 * Ranks articles for a free-text query. Every term must appear somewhere in
 * the article; results are ordered by weighted hits, ties keep content order.
 * A blank query returns no results.
 */
export function searchHelpArticles(articles: readonly HelpArticle[], query: string): HelpArticle[] {
  // Keep '.' and ':' inside tokens (4.5:1, 2.2) but drop them as sentence punctuation.
  const terms = normalize(query)
    .split(' ')
    .map((term) => term.replace(/^[.:]+|[.:]+$/g, ''))
    .filter(Boolean);
  if (terms.length === 0) return [];

  const scored = articles.map((article, index) => {
    const fields = {
      title: normalize(article.title),
      keywords: normalize(article.keywords.join(' ')),
      summary: normalize(article.summary),
      body: normalize(articleBody(article)),
    };
    let score = 0;
    for (const term of terms) {
      let termScore = 0;
      for (const field of Object.keys(WEIGHTS) as Array<keyof typeof WEIGHTS>) {
        if (fields[field].includes(term)) termScore += WEIGHTS[field];
      }
      if (termScore === 0) return { article, index, score: 0 };
      score += termScore;
    }
    return { article, index, score };
  });

  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.article);
}
