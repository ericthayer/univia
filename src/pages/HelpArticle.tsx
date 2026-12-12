import { Link as RouterLink, useParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import { getHelpArticle, type HelpArticleLink } from '../config/helpArticles';
import { HELP_CATEGORIES } from '../config/helpContent';
import { ROUTE_PATHS } from '../config/navigation';
import { HelpArticleBody } from '../components/help/HelpArticleBody/HelpArticleBody';
import { BezelCard } from '../components/ui/BezelCard/BezelCard';
import { PageCanvas } from '../components/ui/PageCanvas/PageCanvas';
import { PageHeader } from '../components/ui/PageHeader/PageHeader';
import { SectionHeader } from '../components/ui/SectionHeader/SectionHeader';
import Icon from '../components/ui/Icon';
import { controlRadius } from '../theme/tokens';
import NotFound from './NotFound';

function RelatedLink({ link }: { link: HelpArticleLink }) {
  const external = /^https?:\/\//.test(link.to);
  return external ? (
    <Link href={link.to} target="_blank" rel="noreferrer" aria-label={`${link.label} (opens in a new tab)`}>
      {link.label}
    </Link>
  ) : (
    <Link component={RouterLink} to={link.to}>
      {link.label}
    </Link>
  );
}

/** One Help Center article at /help/:articleId. Unknown ids show the Not Found page. */
export default function HelpArticle() {
  const { articleId } = useParams<{ articleId: string }>();
  const article = getHelpArticle(articleId);
  if (!article) return <NotFound />;

  const category = HELP_CATEGORIES.find((c) => c.id === article.categoryId);

  return (
    <PageCanvas>
      <Button
        component={RouterLink}
        to={category ? `${ROUTE_PATHS.HELP}?category=${category.id}` : ROUTE_PATHS.HELP}
        startIcon={<Icon name="arrow_back" />}
        sx={{
          alignSelf: 'flex-start',
          borderRadius: controlRadius,
          minHeight: 44,
          px: 2,
          ml: -2,
          mb: 1,
          textDecoration: 'none !important',
        }}
      >
        {category ? category.title : 'Help Center'}
      </Button>

      <PageHeader eyebrow="Help Center" title={article.title} titleComponent="h1" description={article.summary} />

      <BezelCard component="article" aria-label={article.title}>
        <HelpArticleBody sections={article.sections} />
      </BezelCard>

      {article.related && article.related.length > 0 && (
        <BezelCard component="section" aria-labelledby="related-title" sx={{ mt: 3 }}>
          <SectionHeader id="related-title" title="Related" dense />
          <Box component="ul" sx={{ m: 0, pl: 3, display: 'grid', gap: 1 }}>
            {article.related.map((link) => (
              <li key={link.to}>
                <RelatedLink link={link} />
              </li>
            ))}
          </Box>
        </BezelCard>
      )}
    </PageCanvas>
  );
}
