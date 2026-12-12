import { useMemo } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { srOnly } from '../components/ui/srOnly';
import HelpSearchBar from '../components/help/HelpSearchBar';
import HelpCategoryCard from '../components/help/HelpCategoryCard';
import { HelpArticleListCard } from '../components/help/HelpArticleListCard/HelpArticleListCard';
import HelpTipCard from '../components/help/HelpTipCard';
import { HELP_CATEGORIES, FEATURED_ARTICLES, HELP_TIPS, COMMON_TOPICS } from '../config/helpContent';
import { HELP_ARTICLES, getCategoryArticles } from '../config/helpArticles';
import { ROUTE_PATHS } from '../config/navigation';
import { searchHelpArticles } from '../utils/helpSearch';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { SectionHeader } from '../components/ui/SectionHeader/SectionHeader';
import { TonePill } from '../components/ui/TonePill/TonePill';
import { controlRadius } from '../theme/tokens';

const AUTO_GRID_SX = (min: string) =>
  ({
    display: 'grid',
    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${min}), 1fr))`,
    gap: 3,
    listStyle: 'none',
    m: 0,
    p: 0,
  }) as const;

const topicHref = (topic: string): string => `${ROUTE_PATHS.HELP}?${new URLSearchParams({ q: topic })}`;

/** Search results or one category's articles, driven by `?q=` / `?category=`. */
function useHelpFilter() {
  const [params] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  const category = HELP_CATEGORIES.find((c) => c.id === params.get('category'));
  const articles = useMemo(
    () => (query ? searchHelpArticles(HELP_ARTICLES, query) : category ? getCategoryArticles(category.id) : []),
    [query, category],
  );
  const title = query ? `Results for “${query}”` : (category?.title ?? '');
  return { query, active: Boolean(query || category), title, articles };
}

export default function HelpCenter() {
  const navigate = useNavigate();
  const filter = useHelpFilter();
  const handleSearch = (query: string) => navigate(topicHref(query));

  return (
    <PageCanvas maxWidth="lg">
      <PageHeader eyebrow="Support" title="How can we help?" description="Search the guides or pick a topic below." />

      <Box sx={{ mb: { xs: 5, md: 8 } }}>
        <HelpSearchBar defaultQuery={filter.query} onSearch={handleSearch} />
        <Box sx={{ mt: 2.5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.5, rowGap: 0.5 }}>
          <Typography variant="body2" color="text.secondary" id="common-topics-label">
            Common topics
          </Typography>
          <Box
            component="ul"
            aria-labelledby="common-topics-label"
            sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, listStyle: 'none', m: 0, p: 0 }}
          >
            {COMMON_TOPICS.map((topic) => (
              <li key={topic}>
                <ButtonBase
                  component={RouterLink}
                  to={topicHref(topic)}
                  aria-label={`Search for ${topic}`}
                  sx={{
                    minHeight: 44,
                    px: 0.5,
                    borderRadius: controlRadius,
                    '& > span': {
                      transition: (theme) =>
                        `color ${theme.transitions.duration.standard}ms ${theme.transitions.easing.easeOut}, border-color ${theme.transitions.duration.standard}ms ${theme.transitions.easing.easeOut}`,
                    },
                    '&:hover > span': { color: 'text.primary', borderColor: 'text.secondary' },
                    '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
                  }}
                >
                  <TonePill variant="outline">{topic}</TonePill>
                </ButtonBase>
              </li>
            ))}
          </Box>
        </Box>
      </Box>

      <Box role="status" aria-live="polite" sx={srOnly}>
        {/* Name the filter so switching between equal-sized lists is still announced. */}
        {filter.active
          ? `${filter.title}: ${filter.articles.length} ${filter.articles.length === 1 ? 'article' : 'articles'} found`
          : ''}
      </Box>
      {filter.active && (
        <Box sx={{ mb: { xs: 5, md: 8 } }}>
          <HelpArticleListCard
            titleId="help-results-title"
            title={filter.title}
            articles={filter.articles}
            action={
              <Button component={RouterLink} to={ROUTE_PATHS.HELP} size="small" sx={{ borderRadius: controlRadius }}>
                Clear
              </Button>
            }
            empty={
              <Typography variant="body2" color="text.secondary">
                No articles match. Try a shorter search, or pick a topic below.
              </Typography>
            }
          />
        </Box>
      )}

      <Box component="section" aria-label="Help categories" sx={{ mb: { xs: 5, md: 8 } }}>
        <Box component="ul" sx={AUTO_GRID_SX('17rem')}>
          {HELP_CATEGORIES.map((category, index) => (
            <Box component="li" key={category.id} sx={{ minWidth: 0 }}>
              <HelpCategoryCard category={category} reveal={index} to={`${ROUTE_PATHS.HELP}?category=${category.id}`} />
            </Box>
          ))}
        </Box>
      </Box>

      <HelpArticleListCard
        titleId="featured-articles-title"
        title="Featured articles"
        articles={FEATURED_ARTICLES}
        sx={{ mb: { xs: 5, md: 8 } }}
      />

      <Box component="section" aria-labelledby="quick-tips-title">
        <SectionHeader id="quick-tips-title" title="Quick Tips" />
        <Box component="ul" sx={AUTO_GRID_SX('16rem')}>
          {HELP_TIPS.map((tip, index) => (
            <Box component="li" key={tip.id} sx={{ minWidth: 0 }}>
              <HelpTipCard tip={tip} reveal={index} />
            </Box>
          ))}
        </Box>
      </Box>
    </PageCanvas>
  );
}
