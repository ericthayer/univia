import { Box } from '@mui/material';
import logoUniviaUrl from '../../assets/images/logo-univia.svg';

/** viewBox of logo-univia.svg (790 x 261). */
const LOGO_ASPECT_RATIO = '790 / 261';
/** Share of the badge left visible above the footer's bottom edge. */
const VISIBLE_SHARE = 0.5;

/**
 * Oversized, low-contrast Univia badge layered behind the footer content and
 * cropped at the bottom edge, so it adds texture without adding height.
 * Needs a positioned parent with `isolation: isolate` and `overflow: hidden`.
 * The SVG is a mask, so the fill follows the color scheme and the knocked-out
 * letters show the footer background. Decorative: the header logo names the site.
 */
export default function FooterWordmark() {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'absolute',
        zIndex: -1,
        left: 'calc(20px + env(safe-area-inset-left))',
        right: 'calc(20px + env(safe-area-inset-right))',
        bottom: 0,
        overflow: 'hidden',
        aspectRatio: `790 / ${Math.round(261 * VISIBLE_SHARE)}`,
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      <Box
        sx={{
          width: '100%',
          aspectRatio: LOGO_ASPECT_RATIO,
          backgroundColor: 'rgba(var(--mui-palette-text-primaryChannel) / 0.07)',
          mask: `url("${logoUniviaUrl}") center / contain no-repeat`,
          WebkitMask: `url("${logoUniviaUrl}") center / contain no-repeat`,
        }}
      />
    </Box>
  );
}
