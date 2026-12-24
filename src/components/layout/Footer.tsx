import { Box, Link, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import type { SystemStyleObject } from '@mui/system';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import LegalDialog from './LegalDialog';
import { FooterLandscape } from './FooterLandscape/FooterLandscape';
import { FOOTER_LINK_GROUPS, FOOTER_TAGLINE, type FooterLink, type LegalDocument } from './footerLinks';
import packageJson from '../../../package.json';
import { normalizeAppVersion } from '../../config/appVersion';

const appVersion = normalizeAppVersion(import.meta.env.VITE_APP_VERSION, packageJson.version);

/** Footer links read as type, not buttons: quiet at rest, underline on hover, clear focus ring. */
const footerLinkSx: SystemStyleObject<Theme> = {
  display: 'inline-block',
  py: 0.5,
  font: 'inherit',
  fontSize: '0.9375rem',
  fontWeight: 500,
  lineHeight: 1.4,
  color: 'text.primary',
  textDecoration: 'none',
  textAlign: 'left',
  textUnderlineOffset: '0.2em',
  '&:hover': { textDecoration: 'underline' },
  '&:focus-visible': {
    outline: '2px solid var(--mui-palette-primary-main)',
    outlineOffset: 2,
    borderRadius: '2px',
  },
};

const metaSx: SystemStyleObject<Theme> = {
  fontSize: '0.8125rem',
  color: 'text.secondary',
  fontVariantNumeric: 'tabular-nums',
};

export default function Footer() {
  const [legalDocument, setLegalDocument] = useState<LegalDocument>('Terms');
  const [legalOpen, setLegalOpen] = useState(false);

  const openLegal = (document: LegalDocument): void => {
    setLegalDocument(document);
    setLegalOpen(true);
  };

  const renderLink = (link: FooterLink) =>
    link.kind === 'route' ? (
      <Link component={RouterLink} to={link.to} sx={footerLinkSx}>
        {link.label}
      </Link>
    ) : (
      <Link component="button" type="button" onClick={() => openLegal(link.document)} sx={footerLinkSx}>
        {link.label}
      </Link>
    );

  return (
    <Box
      component="footer"
      sx={{
        // Use grid layering so fixed page controls can paint above the footer.
        display: 'grid',
        borderTop: '1px solid var(--mui-palette-divider)',
        backgroundColor: 'background.default',
        pb: 'env(safe-area-inset-bottom)',
      }}
    >
      <FooterLandscape />
      <Box
        sx={{
          gridArea: '1 / 1',
          width: '100%',
          minWidth: 0,
          containerType: 'inline-size',
          containerName: 'site-footer',
          maxWidth: 'lg',
          mx: 'auto',
          pt: { xs: 5, md: 6 },
          pb: { xs: 3, md: 4 },
          '--footer-gutter': theme => ({ xs: theme.spacing(2), sm: theme.spacing(4) }),
          pl: 'calc(var(--footer-gutter) + env(safe-area-inset-left))',
          pr: 'calc(var(--footer-gutter) + env(safe-area-inset-right))',
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gap: 5,
            gridTemplateColumns: '1fr',
            '@container site-footer (min-width: 56rem)': {
              gridTemplateColumns: 'minmax(0, 5fr) minmax(0, 7fr)',
              gap: 8,
            },
          }}
        >
          <Typography
            sx={{
              maxWidth: '30ch',
              fontSize: { xs: '1.25rem', md: '1.5rem' },
              fontWeight: 550,
              lineHeight: 1.3,
              letterSpacing: '-0.015em',
              textWrap: 'balance',
            }}
          >
            {FOOTER_TAGLINE}
          </Typography>

          <Box
            component="nav"
            aria-label="Footer"
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              columnGap: 3,
              rowGap: 4,
              '@container site-footer (min-width: 30rem)': {
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              },
            }}
          >
            {FOOTER_LINK_GROUPS.map((group) => (
              <Box key={group.id} component="section" aria-labelledby={`footer-${group.id}`}>
                <Typography
                  id={`footer-${group.id}`}
                  component="h2"
                  sx={{
                    mb: 1.5,
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    color: 'text.secondary',
                  }}
                >
                  {group.title}
                </Typography>
                <Box
                  component="ul"
                  sx={{
                    listStyle: 'none',
                    m: 0,
                    p: 0,
                    display: 'grid',
                    gap: 0.5,
                  }}
                >
                  {group.links.map((link) => (
                    <li key={link.label}>{renderLink(link)}</li>
                  ))}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: 2,
            flexWrap: 'wrap',
            mt: { xs: 5, md: 6 },
          }}
        >
          <Typography component="p" sx={metaSx}>
            © {new Date().getFullYear()} Univia
          </Typography>
          <Link
            component={RouterLink}
            to="/pattern-library"
            aria-label={`Version ${appVersion}, open the pattern library`}
            sx={{ ...footerLinkSx, ...metaSx }}
          >
            v{appVersion}
          </Link>
        </Box>
      </Box>

      <LegalDialog open={legalOpen} title={legalDocument} onClose={() => setLegalOpen(false)} />
    </Box>
  );
}
