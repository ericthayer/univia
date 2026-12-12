import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { SectionHeader } from '../../ui/SectionHeader/SectionHeader';
import FeaturedArticle from '../FeaturedArticle';

export interface HelpArticleListItem {
  id: string;
  title: string;
}

interface HelpArticleListCardProps {
  titleId: string;
  title: string;
  articles: readonly HelpArticleListItem[];
  /** Header action, e.g. a Clear link. */
  action?: ReactNode;
  /** Shown instead of the list when there are no articles. */
  empty?: ReactNode;
  /** Applies to the card's content area, as BezelCard's `sx` does. */
  sx?: SxProps<Theme>;
}

/** A titled, hairline-divided list of help articles, each linking to its page. */
export function HelpArticleListCard({ titleId, title, articles, action, empty, sx }: HelpArticleListCardProps) {
  return (
    <BezelCard
      component="section"
      aria-labelledby={titleId}
      padding="none"
      sx={[{ overflow: 'hidden' }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      <Box sx={{ px: 3, pt: 3, pb: 2 }}>
        <SectionHeader id={titleId} title={title} meta={articles.length} dense action={action} />
      </Box>
      {articles.length > 0 ? (
        <Box
          component="ul"
          sx={{
            listStyle: 'none',
            m: 0,
            p: 0,
            borderTop: '1px solid',
            borderColor: 'divider',
          }}
        >
          {articles.map((article) => (
            <FeaturedArticle key={article.id} article={article} to={`/help/${article.id}`} />
          ))}
        </Box>
      ) : (
        empty && <Box sx={{ px: 3, pb: 3 }}>{empty}</Box>
      )}
    </BezelCard>
  );
}
