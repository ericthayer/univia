import { Box } from '@mui/material';
import { useId } from 'react';

// The outer hills extend beyond the usual desktop crop. Keeping the horizon
// centered lets narrow screens show the whole bend without stretching the sun.
const ridge = 'M-1280 66 C-960 250 -850 -15 -590 102 S-300 65 -175 112 S-28 143 75 128 S255 20 415 85 S650 141 810 76 S1100 160 1280 60';
const foothills = 'M-1280 110 C-920 10 -760 260 -490 140 S-240 193 30 148 S275 166 470 110 S810 235 1020 126 S1190 110 1280 120';
const valley = 'M-1280 200 C-880 290 -735 40 -440 160 S-50 240 222 162 S520 242 765 154 S1070 230 1280 145';
const foreground = 'M-1280 118 C-910 325 -730 140 -510 204 S-80 288 215 218 S560 120 810 228 S1100 235 1280 184';

// Two tapering edges meet at the horizon. The broad return curve echoes the U.
const road = `M0 141
  C-40 148 102 152 52 161
  C10 169 -151 170 -167 197
  C-195 246 80 251 61 325
  H402
  C315 231 -122 225 -104 197
  C-94 181 54 177 78 162
  C98 149 -27 149 0 141Z`;

export function FooterLandscape() {
  const id = useId();
  const dots = `url(#${id}-dots)`;

  return (
    <Box
      component="svg"
      aria-hidden="true"
      focusable="false"
      viewBox="-1280 0 2560 320"
      preserveAspectRatio="xMidYMax slice"
      sx={{
        gridArea: '1 / 1',
        alignSelf: 'end',
        // Only the content sizes the shared grid row.
        contain: 'size',
        minHeight: 0,
        display: 'block',
        width: '100%',
        height: '100%',
        maxHeight: { xs: 'clamp(100px, 28vw, 140px)', sm: 'clamp(160px, 21vw, 220px)', lg: 'clamp(240px, 18vw, 320px)' },
        color: 'text.primary',
        fill: 'currentColor',
        pointerEvents: 'none',
        '@media (forced-colors: active), print': { display: 'none' },
      }}
    >
      <defs>
        <pattern id={`${id}-dots`} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="1.75" cy="1.75" r="1.15" />
          <circle cx="5.25" cy="5.25" r="1.15" />
        </pattern>
        <clipPath id={`${id}-road`}>
          <path d={road} />
        </clipPath>
        <linearGradient id={`${id}-fade`} x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="40%" stopColor="white" />
        </linearGradient>
        <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x="-1280" y="0" width="2560" height="320">
          <rect x="-1280" width="2560" height="320" fill={`url(#${id}-fade)`} />
        </mask>
      </defs>

      <g mask={`url(#${id}-mask)`} opacity=".5">
        <circle cy="102" r="70" fill={dots} opacity=".19" />
        <circle cy="102" r="70" opacity=".035" />
        <path d={`${ridge} V320 H-1280Z`} fill="var(--mui-palette-background-default)" />
        <path d={`${ridge} V320 H-1280Z`} fill={dots} opacity=".12" />
        <path d={`${foothills} V320 H-1280Z`} opacity=".035" />
        <path d={`${valley} V320 H-1280Z`} fill={dots} opacity=".23" />
        <path d={`${foreground} V320 H-1280Z`} opacity=".045" />

        <Box component="g" stroke="currentColor" fill="none" opacity=".11" sx={{ display: { xs: 'none', sm: 'inline' } }}>
          {[0, 5, 12, 21, 32, 45, 60, 77, 96, 117, 140].map(offset => (
            <path key={offset} d={valley} transform={`translate(0 ${offset})`} />
          ))}
        </Box>

        <path d={road} fill="var(--mui-palette-background-default)" />
        <g clipPath={`url(#${id}-road)`} fill="none" stroke="currentColor">
          <path d={road} strokeWidth="3" opacity=".18" />
          <g opacity=".13" strokeWidth="1.5">
            <path d="M0 141 C-32 148 108 151 65 161 C30 173 -126 175 -136 197 C-150 235 209 241 230 325" />
            <path d="M-148 195 C-167 239 150 247 141 325 M-120 195 C-130 231 272 237 316 325" />
            <path d="M-10 298 Q185 270 425 299 M-45 267 Q120 241 310 257 M-102 244 Q8 222 142 232
                     M-148 224 Q-77 208 5 217 M-175 206 Q-138 198 -92 204 M-175 193 L-95 197
                     M-136 181 L-85 192 M-78 174 L-50 187 M-21 168 L-4 181 M26 165 L35 177
                     M52 158 L72 169 M51 155 L84 151 M24 154 L42 147" />
          </g>
        </g>
      </g>
    </Box>
  );
}
