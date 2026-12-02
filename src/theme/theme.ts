import { createTheme } from '@mui/material/styles';
import type { CSSProperties } from 'react';
import { controlRadius, motionTokens, primitiveTokens, surfaceTokens } from './tokens';

/** Below the `sm` breakpoint (600px). Kept literal so static overrides can use it. */
const MOBILE_QUERY = '@media (max-width: 599.95px)';

declare module '@mui/material/styles' {
  interface BreakpointOverrides {
    tiny: true;
    xxl: true;
  }

  /** Contrast-safe foregrounds for tone-colored text (SPEC §3.3). */
  interface Palette {
    toneText: { success: string; warning: string; error: string; info: string };
  }
  interface PaletteOptions {
    toneText?: { success: string; warning: string; error: string; info: string };
  }

  /** Nested-bezel surface geometry (docs/specs/ui-refresh/SPEC.md §3.1). */
  interface Theme {
    surfaces: typeof surfaceTokens;
  }
  interface ThemeOptions {
    surfaces?: typeof surfaceTokens;
  }

  interface Easing {
    /** Mass-simulating curve for transform and shadow moves. */
    spring: string;
  }
  interface Duration {
    /** Reserved for transform and shadow moves. */
    slow: number;
  }

  interface TypographyVariants {
    eyebrow: CSSProperties;
    metric: CSSProperties;
  }
  interface TypographyVariantsOptions {
    eyebrow?: CSSProperties;
    metric?: CSSProperties;
  }
}

declare module '@mui/material/Typography' {
  interface TypographyPropsVariantOverrides {
    eyebrow: true;
    metric: true;
  }
}

declare module '@mui/material/Grid' {
  interface GridPropsSizeOverrides {
    tiny: true;
  }
}

const theme = createTheme({
  cssVariables: {
    colorSchemeSelector: 'data-color-scheme',
  },
  transitions: {
    duration: {
      shortest: 150,
      shorter: 200,
      short: 250,
      standard: 300,
      complex: 375,
      enteringScreen: 225,
      leavingScreen: 195,
      slow: motionTokens.slow,
    },
    easing: {
      easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
      easeOut: 'cubic-bezier(0.0, 0, 0.2, 1)',
      easeIn: 'cubic-bezier(0.4, 0, 1, 1)',
      sharp: 'cubic-bezier(0.4, 0, 0.6, 1)',
      spring: motionTokens.spring,
    },
  },
  surfaces: surfaceTokens,
  colorSchemes: {
    light: {
      palette: primitiveTokens.light,
    },
    dark: {
      palette: primitiveTokens.dark,
    },
  },
  typography: {
    fontFamily: '"DM Sans", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontWeightRegular: 475,
    h1: {
      fontSize: '2.5rem',
      fontWeight: 700,
      lineHeight: 1.2,
      letterSpacing: '-0.02em',
    },
    h2: {
      fontSize: '2rem',
      fontWeight: 700,
      lineHeight: 1.3,
      letterSpacing: '-0.01em',
    },
    h3: {
      fontSize: '1.5rem',
      fontWeight: 700,
      lineHeight: 1.4,
    },
    h4: {
      fontSize: '1.25rem',
      fontWeight: 700,
      lineHeight: 1.4,
    },
    h5: {
      fontSize: '1.125rem',
      fontWeight: 700,
      lineHeight: 1.5,
    },
    h6: {
      fontSize: '1rem',
      fontWeight: 600,
      lineHeight: 1.5,
    },
    body1: {
      fontSize: '1rem',
      lineHeight: 1.6,
      fontWeight: 450,
    },
    body2: {
      fontSize: '0.875rem',
      lineHeight: 1.6,
      fontWeight: 450,
    },
    button: {
      textTransform: 'none',
      fontWeight: 550,
      letterSpacing: '0.01em',
    },
    // Additive variants for the refreshed pages (SPEC §3.2).
    eyebrow: {
      fontSize: '0.6875rem',
      fontWeight: 600,
      lineHeight: 1.4,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: 'var(--mui-palette-text-secondary)',
    },
    metric: {
      fontSize: 'clamp(2.25rem, 6cqw, 3.5rem)',
      fontWeight: 650,
      lineHeight: 1,
      letterSpacing: '-0.03em',
      fontVariantNumeric: 'tabular-nums',
    },
  },
  shape: {
    borderRadius: 4,
  },
  shadows: [
    'none',
    '0 1px 2px rgba(0, 0, 0, 0.05)',
    '0 1px 3px rgba(0, 0, 0, 0.1)',
    '0 1px 4px rgba(0, 0, 0, 0.1)',
    '0 2px 4px rgba(0, 0, 0, 0.1)',
    '0 2px 8px rgba(0, 0, 0, 0.1)',
    '0 4px 8px rgba(0, 0, 0, 0.1)',
    '0 4px 16px rgba(0, 0, 0, 0.1)',
    '0 8px 16px rgba(0, 0, 0, 0.1)',
    '0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.24)',
    '0 3px 6px rgba(0,0,0,0.15), 0 2px 4px rgba(0,0,0,0.12)',
    '0 10px 20px rgba(0,0,0,0.15), 0 3px 6px rgba(0,0,0,0.10)',
    '0 15px 25px rgba(0,0,0,0.15), 0 5px 10px rgba(0,0,0,0.05)',
    '0 20px 40px rgba(0,0,0,0.2)',
    '0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.24)',
    '0 3px 6px rgba(0,0,0,0.15), 0 2px 4px rgba(0,0,0,0.12)',
    '0 10px 20px rgba(0,0,0,0.15), 0 3px 6px rgba(0,0,0,0.10)',
    '0 15px 25px rgba(0,0,0,0.15), 0 5px 10px rgba(0,0,0,0.05)',
    '0 20px 40px rgba(0,0,0,0.2)',
    '0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.24)',
    '0 3px 6px rgba(0,0,0,0.15), 0 2px 4px rgba(0,0,0,0.12)',
    '0 10px 20px rgba(0,0,0,0.15), 0 3px 6px rgba(0,0,0,0.10)',
    '0 15px 25px rgba(0,0,0,0.15), 0 5px 10px rgba(0,0,0,0.05)',
    '0 20px 40px rgba(0,0,0,0.2)',
    '0 20px 60px rgba(0, 0, 0, 0.15)',
  ],
  breakpoints: {
    values: {
      xs: 0,
      tiny: 360,
      sm: 600,
      md: 900,
      lg: 1200,
      xl: 1536,
      xxl: 1800,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        'a': {
          color: 'inherit',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: controlRadius,
          borderWidth: 2,
          fontSize: '1rem',
          fontWeight: 550,
          textTransform: 'none',

          '&.Mui-disabled': {
            color: 'var(--mui-palette-text-secondary)',
            borderWidth: 2,
            pointerEvents: 'all',
            cursor: 'not-allowed',
          },

          // Phones: one button height and type size for every contained and
          // outlined button regardless of `size` or per-instance minHeight.
          // `&&` outranks instance `sx` so 44/48/54px variants collapse to one.
          // Header controls (Menu, Sign In) keep their 44px pill height.
          [MOBILE_QUERY]: {
            '&&.MuiButton-contained:not(.MuiAppBar-root *), &&.MuiButton-outlined:not(.MuiAppBar-root *)': {
              minHeight: surfaceTokens.controlHeightMobile,
              paddingTop: 0,
              paddingBottom: 0,
              fontSize: '1rem',
            },
          },
        },
        contained: {
          boxShadow: 'none',
          '&:hover': {
            boxShadow: 'none',
          },
        },
        outlined: {
          borderWidth: '2px',
          '&:hover': {
            borderWidth: '2px',
          },
        },
        text: {
          color: 'var(--mui-palette-action-active)',
          minWidth: 'auto',
          textDecoration: 'underline !important',
          '&:hover': {
            color: 'var(--mui-palette-text-primary)',
          },
        },       
        sizeLarge: {
          padding: '.875rem 1.5rem',
          fontSize: '1.125rem',
        },
        sizeSmall: {
          fontSize: '0.875rem',
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 4,
          boxShadow: 'none',
          border: '1px solid var(--mui-palette-divider)',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 4,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        // Dark mode: drop the elevation overlay that lifts dialogs to mid-grey and
        // sit them on the paper surface, separated from the backdrop by a hairline.
        paper: ({ theme }) =>
          theme.applyStyles('dark', {
            backgroundImage: 'none',
            backgroundColor: (theme.vars ?? theme).palette.background.paper,
            border: `1px solid ${(theme.vars ?? theme).palette.divider}`,
          }),
      },
    },
    MuiPopper: {
      styleOverrides: {
        root: {
          '.MuiTooltip-tooltip': {
            fontSize: '0.8rem !important',
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 'var(--mui-shape-borderRadius)',
          fontWeight: 550,
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          boxShadow: 'none',
          borderBottom: '1px solid var(--mui-palette-divider)',
        },
      },
    },
    MuiTypography: {
      defaultProps: {
        variantMapping: {
          eyebrow: 'span',
          metric: 'p',
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {          
          '.MuiTypography-root': {
            fontWeight: 550,
          },
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {          
          minHeight: 44,
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {          
          background: 'var(--mui-palette-background-default)',
          borderRadius: controlRadius,
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: controlRadius,
        },
        // Browser autofill paints its own (blue/yellow) fill on the inner
        // input. Cover it with the field's own background and keep the theme
        // text colour, so autofilled fields look like typed ones.
        input: {
          '&:-webkit-autofill, &:-webkit-autofill:hover, &:-webkit-autofill:focus, &:autofill': {
            WebkitBoxShadow: '0 0 0 100px var(--mui-palette-background-default) inset',
            boxShadow: '0 0 0 100px var(--mui-palette-background-default) inset',
            WebkitTextFillColor: 'var(--mui-palette-text-primary)',
            caretColor: 'var(--mui-palette-text-primary)',
            borderRadius: 'inherit',
            transition: 'background-color 99999s ease-out 0s',
          },
        },
      },
    },
  },
});

export default theme;
