// Public page rhythm in MUI spacing units. Apply once per section boundary.
export const publicSectionGap = { xs: 6, sm: 8, lg: 12, xl: 16, xxl: 18 } as const;
export const heroPadding = { xs: 6, sm: 9, lg: 14, xl: 18, xxl: 20 } as const;

export const primitiveTokens = {
  light: {
    primary: {
      main: '#252525',
      light: '#333333',
      dark: '#252525',
      contrastText: '#FCFCFC',
    },
    secondary: {
      main: '#666666',
      light: '#999999',
      dark: '#333333',
      contrastText: '#FCFCFC',
    },
    success: {
      main: '#166534',
      light: '#15803d',
      dark: '#14532d',
      contrastText: '#FCFCFC',
    },
    warning: {
      main: '#ca8a04',
      light: '#eab308',
      dark: '#a16207',
      contrastText: '#FCFCFC',
    },
    error: {
      main: '#b91c1c',
      light: '#dc2626',
      dark: '#991b1b',
      contrastText: '#FCFCFC',
    },
    background: {
      default: '#FCFCFC',
      paper: '#F5F5F5',
    },
    text: {
      primary: '#252525',
      secondary: '#666666',
    },
    divider: '#E1E1E1',
    // Foreground shades for tone-colored text. The `main` fills are built for
    // bars and accents and fall short of 4.5:1 as small text on light surfaces.
    toneText: {
      success: '#166534',
      warning: '#854d0e',
      error: '#b91c1c',
      info: '#01579b',
    },
  },
  dark: {
    primary: {
      main: '#FCFCFC',
      light: '#F5F5F5',
      dark: '#E5E5E5',
      contrastText: '#252525',
    },
    secondary: {
      main: '#A3A3A3',
      light: '#D4D4D4',
      dark: '#737373',
      contrastText: '#252525',
    },
    success: {
      main: '#4ade80',
      light: '#86efac',
      dark: '#22c55e',
      contrastText: '#252525',
    },
    warning: {
      main: '#facc15',
      light: '#fde047',
      dark: '#eab308',
      contrastText: '#252525',
    },
    error: {
      main: '#f87171',
      light: '#fca5a5',
      dark: '#ef4444',
      contrastText: '#252525',
    },
    background: {
      default: '#0A0A0A',
      paper: '#171717',
    },
    text: {
      primary: '#FAFAFA',
      secondary: '#A3A3A3',
    },
    divider: '#333',
    toneText: {
      success: '#4ade80',
      warning: '#facc15',
      error: '#f87171',
      info: '#4fc3f7',
    },
  },
} as const;

/**
 * Surface tokens for the card system (docs/specs/ui-refresh/SPEC.md §3.1).
 * Cards are a single surface: the shell carries the border and the paper fill,
 * with no inset tray. `coreRadius` is the shell radius minus the 1px border, so
 * full-bleed interactive areas inside a card follow its corners.
 */
export const surfaceTokens = {
  shellRadius: 20,
  shellInset: 0,
  coreRadius: 19,
  /** Buttons, inputs, selects and other interactive controls. Chips stay pill-shaped. */
  controlRadius: 16,
  /**
   * Single button height on phones (< sm). Every contained/outlined button, of
   * any size, renders at this height so stacked CTAs line up.
   */
  controlHeightMobile: 48,
} as const;

/**
 * Light-scheme card surface. `background.paper` (#F5F5F5) sits too close to the
 * page (#FCFCFC) to read as a card on phones, so light cards lift to white with
 * a firmer hairline. Dark cards keep `background.paper` + `divider`.
 */
export const cardTokens = {
  light: {
    fill: '#FFFFFF',
    border: '#D4D4D4',
  },
} as const;

/** CSS length for interactive controls, usable directly in `sx`. */
export const controlRadius = `${surfaceTokens.controlRadius}px`;

/**
 * Motion tokens (SPEC §3.4). `spring` simulates mass; `slow` is reserved for
 * transform/shadow moves, while colors and borders use the standard duration.
 */
export const motionTokens = {
  spring: 'cubic-bezier(0.32, 0.72, 0, 1)',
  slow: 600,
} as const;

/**
 * Card grid tokens (CardGrid). `track` is the narrowest a card may get before
 * the grid drops a column, in rem so it follows the root font size. `gap` is in
 * theme spacing units. Columns top out at four: the grid is built on 12 base
 * tracks, and 12 splits evenly into 1, 2, 3 or 4 cards a row.
 */
export const cardGridTokens = {
  track: {
    /** Compact tiles that pair up even on phones. */
    xs: 9,
    sm: 15,
    md: 18,
    lg: 22,
  },
  gap: 3,
  maxColumns: 4,
  baseTracks: 12,
  /** Page gutters added to container widths for the `@media` fallback. */
  fallbackGutterRem: 4,
} as const;

export type CardGridTrack = keyof typeof cardGridTokens.track;
