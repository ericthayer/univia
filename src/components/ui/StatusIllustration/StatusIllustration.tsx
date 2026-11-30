import Box from '@mui/material/Box';
import { keyframes } from '@mui/material/styles';

export type StatusIllustrationVariant = 'not-found' | 'error' | 'update';

export interface StatusIllustrationProps {
  variant: StatusIllustrationVariant;
  /** Rendered width in px. Height follows the 6:5 viewBox. */
  size?: number;
}

const CX = 120;
const CY = 96;
const R = 62;
const CIRCUMFERENCE = 2 * Math.PI * R;

/** Tone per variant, read from the theme's CSS variables so light/dark swap for free. */
const TONE: Record<StatusIllustrationVariant, string> = {
  'not-found': 'var(--mui-palette-warning-main)',
  error: 'var(--mui-palette-error-main)',
  update: 'var(--mui-palette-success-main)',
};

/** Share of the ring the tone arc covers. */
const ARC: Record<StatusIllustrationVariant, number> = {
  'not-found': 0.28,
  error: 0.72,
  update: 0.34,
};

const sweep = keyframes`
  0%, 100% { transform: rotate(-60deg); }
  50% { transform: rotate(110deg); }
`;
const spin = keyframes`
  to { transform: rotate(360deg); }
`;
const jitter = keyframes`
  0%, 86%, 100% { transform: translate(0, 0); }
  88% { transform: translate(-2px, 1px); }
  90% { transform: translate(2px, -1px); }
  92% { transform: translate(-1px, -1px); }
  94% { transform: translate(1px, 1px); }
`;
const wander = keyframes`
  0%, 100% { transform: translate(0, 0) rotate(0deg); }
  25% { transform: translate(-58px, 10px) rotate(-8deg); }
  50% { transform: translate(-96px, -6px) rotate(4deg); }
  75% { transform: translate(-30px, -14px) rotate(-4deg); }
`;
const blink = keyframes`
  0%, 100% { opacity: 0.2; }
  50% { opacity: 1; }
`;
const flicker = keyframes`
  0%, 70%, 100% { opacity: 0; transform: scale(0.6); }
  74%, 82% { opacity: 1; transform: scale(1); }
  78% { opacity: 0.3; }
`;

/** 12 bezel ticks around the dial, longer at the quarters. */
function Ticks() {
  return (
    <g stroke="var(--mui-palette-text-secondary)" strokeLinecap="round" opacity={0.45}>
      {Array.from({ length: 24 }, (_, i) => {
        const angle = (i / 24) * Math.PI * 2;
        const major = i % 6 === 0;
        const inner = R + 14;
        const outer = inner + (major ? 8 : 4);
        return (
          <line
            key={i}
            x1={CX + inner * Math.cos(angle)}
            y1={CY + inner * Math.sin(angle)}
            x2={CX + outer * Math.cos(angle)}
            y2={CY + outer * Math.sin(angle)}
            strokeWidth={major ? 2.5 : 1.5}
          />
        );
      })}
    </g>
  );
}

function Readout({ variant }: { variant: StatusIllustrationVariant }) {
  if (variant === 'error') {
    return (
      <g fill="var(--mui-palette-text-primary)">
        <rect x={CX - 5} y={CY - 26} width={10} height={34} rx={5} />
        <circle cx={CX} cy={CY + 22} r={6} />
      </g>
    );
  }
  if (variant === 'update') {
    // Refresh arrow: open arc plus a chevron head.
    return (
      <g fill="none" stroke="var(--mui-palette-text-primary)" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round">
        <path d={`M ${CX + 22} ${CY - 8} A 24 24 0 1 0 ${CX + 20} ${CY + 14}`} />
        <path d={`M ${CX + 26} ${CY - 26} L ${CX + 23} ${CY - 7} L ${CX + 4} ${CY - 10}`} />
      </g>
    );
  }
  return (
    <text
      x={CX}
      y={CY + 13}
      textAnchor="middle"
      fill="var(--mui-palette-text-primary)"
      fontSize={40}
      fontWeight={700}
      letterSpacing="-0.04em"
    >
      404
    </text>
  );
}

/**
 * Decorative "instrument" illustration for full-page status screens: the
 * dashboard's score dial reimagined as a lost-signal gauge (404), a faulted
 * gauge (error), or a recalibrating gauge (update). Pure inline SVG + CSS
 * keyframes, no animation runtime. Motion stops under prefers-reduced-motion.
 */
export function StatusIllustration({ variant, size = 240 }: StatusIllustrationProps) {
  const tone = TONE[variant];
  const arcLength = CIRCUMFERENCE * ARC[variant];
  const arcAnimation =
    variant === 'not-found'
      ? `${sweep} 5.5s cubic-bezier(0.32, 0.72, 0, 1) infinite`
      : variant === 'update'
        ? `${spin} 1.6s linear infinite`
        : 'none';

  return (
    <Box
      component="svg"
      viewBox="0 0 240 200"
      width={size}
      height={(size * 200) / 240}
      aria-hidden="true"
      focusable="false"
      data-variant={variant}
      sx={{
        display: 'block',
        maxWidth: '100%',
        height: 'auto',
        overflow: 'visible',
        fontFamily: 'inherit',
        '& .si-arc': {
          transformOrigin: `${CX}px ${CY}px`,
          animation: arcAnimation,
        },
        '& .si-dial': {
          animation: variant === 'error' ? `${jitter} 3.2s steps(1, end) infinite` : 'none',
        },
        '& .si-lens': { animation: `${wander} 7s cubic-bezier(0.45, 0, 0.55, 1) infinite` },
        '& .si-blink': { animation: `${blink} 2.4s ease-in-out infinite` },
        '& .si-blink:nth-of-type(2)': { animationDelay: '0.8s' },
        '& .si-blink:nth-of-type(3)': { animationDelay: '1.6s' },
        '& .si-spark': {
          transformBox: 'fill-box',
          transformOrigin: 'center',
          animation: `${flicker} 3.2s linear infinite`,
        },
        '@media (prefers-reduced-motion: reduce)': {
          '& *': { animation: 'none !important' },
          '& .si-spark': { opacity: 1, transform: 'none' },
        },
      }}
    >
      <g className="si-dial">
        <Ticks />
        <circle cx={CX} cy={CY} r={R} fill="none" stroke="var(--mui-palette-divider)" strokeWidth={12} />
        {/* Start the arc at 12 o'clock. The rotation lives on a wrapper so the
            CSS transform-origin used by the arc animation does not offset it. */}
        <g transform={`rotate(-90 ${CX} ${CY})`}>
          <circle
            className="si-arc"
            cx={CX}
            cy={CY}
            r={R}
            fill="none"
            stroke={tone}
            strokeWidth={12}
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${CIRCUMFERENCE}`}
          />
        </g>
        <Readout variant={variant} />
      </g>

      {variant === 'not-found' && (
        <>
          {/* Floating "signal lost" dots */}
          <g fill={tone}>
            <circle className="si-blink" cx={26} cy={42} r={3} />
            <circle className="si-blink" cx={214} cy={34} r={2.5} />
            <circle className="si-blink" cx={204} cy={168} r={3} />
          </g>
          {/* Magnifier scanning the floor for the missing page */}
          <g className="si-lens">
            <g transform="translate(176 150)">
              <circle r={17} fill="var(--mui-palette-background-default)" stroke="var(--mui-palette-text-primary)" strokeWidth={5} />
              <path d="M -6 -8 A 10 10 0 0 1 6 -9" fill="none" stroke={tone} strokeWidth={3} strokeLinecap="round" />
              <line x1={12} y1={12} x2={28} y2={28} stroke="var(--mui-palette-text-primary)" strokeWidth={7} strokeLinecap="round" />
            </g>
          </g>
        </>
      )}

      {variant === 'error' && (
        <g stroke={tone} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path className="si-spark" d="M 196 34 l -10 14 h 10 l -10 14" />
          <path className="si-spark" d="M 36 150 l 10 -6 M 34 136 l 12 2 M 40 162 l 8 -10" style={{ animationDelay: '0.4s' }} />
        </g>
      )}

      {variant === 'update' && (
        <g fill={tone}>
          <circle className="si-blink" cx={30} cy={48} r={3} />
          <circle className="si-blink" cx={212} cy={40} r={3} />
          <circle className="si-blink" cx={206} cy={164} r={2.5} />
        </g>
      )}
    </Box>
  );
}

export default StatusIllustration;
