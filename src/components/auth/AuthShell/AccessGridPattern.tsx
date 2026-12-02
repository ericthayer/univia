import Box from '@mui/material/Box';

/**
 * Decorative backdrop for the auth brand panel: a 48px layout grid with a
 * 24px ring in every cell, the WCAG 2.2 minimum target size (2.5.8). It is
 * drawn in the text colour at low opacity, so it follows light and dark
 * mode, and fades out from the bottom-left corner toward the top right.
 * Hidden from assistive tech and pointer events.
 */
const CELL = 48;

const tile = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL}" height="${CELL}" viewBox="0 0 ${CELL} ${CELL}">` +
    `<path d="M0 0.5H${CELL}M0.5 0V${CELL}" fill="none" stroke="#000" stroke-width="1"/>` +
    `<circle cx="${CELL / 2}" cy="${CELL / 2}" r="12" fill="none" stroke="#000" stroke-width="1"/>` +
    `<circle cx="${CELL / 2}" cy="${CELL / 2}" r="1.5" fill="#000"/>` +
    `</svg>`,
);

const pattern = `url("data:image/svg+xml,${tile}")`;
const fade = 'linear-gradient(to top right, #000 0%, rgba(0, 0, 0, 0.35) 35%, transparent 70%)';

export function AccessGridPattern() {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'absolute',
        inset: 0,
        zIndex: -1,
        pointerEvents: 'none',
        bgcolor: 'text.primary',
        opacity: 0.07,
        maskImage: `${pattern}, ${fade}`,
        maskSize: `${CELL}px ${CELL}px, 100% 100%`,
        maskRepeat: 'repeat, no-repeat',
        maskPosition: 'left bottom, 0 0',
        maskComposite: 'intersect',
        WebkitMaskImage: `${pattern}, ${fade}`,
        WebkitMaskSize: `${CELL}px ${CELL}px, 100% 100%`,
        WebkitMaskRepeat: 'repeat, no-repeat',
        WebkitMaskPosition: 'left bottom, 0 0',
        WebkitMaskComposite: 'source-in',
        '[data-color-scheme="dark"] &': { opacity: 0.09 },
      }}
    />
  );
}

export default AccessGridPattern;
