import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { HelpArticleSection } from '../../../config/helpArticles';

interface HelpArticleBodyProps {
  sections: readonly HelpArticleSection[];
}

const LIST_SX = { m: 0, pl: 3, display: 'grid', gap: 1 } as const;

/** Article prose: optional h2 per section, then paragraphs, numbered steps and bullets. */
export function HelpArticleBody({ sections }: HelpArticleBodyProps) {
  return (
    <Box sx={{ display: 'grid', gap: 3, maxWidth: '68ch' }}>
      {sections.map((section, index) => (
        <Box component="section" key={section.heading ?? index} sx={{ display: 'grid', gap: 1.5 }}>
          {section.heading && (
            <Typography variant="h6" component="h2" sx={{ fontWeight: 600 }}>
              {section.heading}
            </Typography>
          )}
          {section.paragraphs?.map((paragraph) => (
            <Typography key={paragraph} variant="body1">
              {paragraph}
            </Typography>
          ))}
          {section.steps && (
            <Box component="ol" sx={LIST_SX}>
              {section.steps.map((step) => (
                <Typography component="li" variant="body1" key={step}>
                  {step}
                </Typography>
              ))}
            </Box>
          )}
          {section.bullets && (
            <Box component="ul" sx={LIST_SX}>
              {section.bullets.map((bullet) => (
                <Typography component="li" variant="body1" key={bullet}>
                  {bullet}
                </Typography>
              ))}
            </Box>
          )}
        </Box>
      ))}
    </Box>
  );
}
