# Help Center: search, categories and articles

**Intent:** The Help Center's search box, common-topic pills, category cards and featured articles were placeholders. Eric's call (2026-12-12): wire them up rather than remove them.

**Behavior**
- Articles are static data in `src/config/helpArticles.ts` (14 articles, at least two per category). No backend, no Supabase calls.
- `/help?q=<text>` shows ranked results (`src/utils/helpSearch.ts`: every term must match; title > keywords > summary > body). The search box and the common-topic pills set `q`.
- `/help?category=<id>` lists that category's articles. Category cards are links to it.
- `/help/:articleId` renders one article (`src/pages/HelpArticle.tsx`); featured rows and results link there. Unknown ids render the Not Found page.
- Clear (a link to `/help`) removes the filter. Result counts are announced through a polite live region.
- State lives in the URL, so results and articles are deep-linkable and Back works.

**Components**
- `HelpArticleListCard`: the hairline list surface the featured section already used, now shared by featured, search results and category lists. No visual change.
- `HelpArticleBody`: renders article sections (heading, paragraphs, numbered steps, bullets).
- `HelpCategoryCard` and `FeaturedArticle` take `to` instead of `onClick` and render router links (Cmd/Ctrl+click works).

**Copy rules:** plain language; no compliance, immunity or legal-advice claims. Compliance and demand-letter articles end with a not-legal-advice line.

**Out of scope:** CMS or remote content, analytics, sitemap entries for articles (tracked with the sitemap ticket).

**Changelog**
- 2026-12-12: Created.
