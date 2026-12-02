import Box from '@mui/material/Box';

/**
 * Decorative backdrop for the auth brand panel: concentric hairline rings
 * spreading from the bottom-left corner like a water ripple. The first gap is
 * 24px (the WCAG 2.2 minimum target size, 2.5.8) and each gap after it is a
 * little wider. Drawn in the text colour at low opacity through a mask, so it
 * follows light and dark mode, and fades out toward the top right.
 * Hidden from assistive tech and pointer events.
 */
const FIRST_GAP = 24;
const GROWTH = 1.12;
const MAX_RADIUS = 2400;

function rippleStops(): string {
  const stops: string[] = [];
  let radius = 0;
  let gap = FIRST_GAP;
  while (radius < MAX_RADIUS) {
    radius += gap;
    const r = Math.round(radius);
    stops.push(`transparent ${r - 1}px`, `#000 ${r - 1}px`, `#000 ${r}px`, `transparent ${r}px`);
    gap *= GROWTH;
  }
  return stops.join(', ');
}

const ripple = `radial-gradient(circle at 0 100%, transparent 0, ${rippleStops()})`;
const fade = 'linear-gradient(to top right, #000 0%, rgba(0, 0, 0, 0.4) 40%, transparent 75%)';

export function AccessRipplePattern() {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'absolute',
        inset: 0,
        zIndex: -1,
        pointerEvents: 'none',
        bgcolor: 'text.primary',
        opacity: 0.1,
        maskImage: `${ripple}, ${fade}`,
        maskSize: '100% 100%, 100% 100%',
        maskRepeat: 'no-repeat, no-repeat',
        maskComposite: 'intersect',
        WebkitMaskImage: `${ripple}, ${fade}`,
        WebkitMaskSize: '100% 100%, 100% 100%',
        WebkitMaskRepeat: 'no-repeat, no-repeat',
        WebkitMaskComposite: 'source-in',
        '[data-color-scheme="dark"] &': { opacity: 0.12 },
      }}
    />
  );
}

export default AccessRipplePattern;
