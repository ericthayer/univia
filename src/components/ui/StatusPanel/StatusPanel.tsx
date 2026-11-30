import { ReactNode, useEffect, useRef } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { StatusIllustration, StatusIllustrationVariant } from '../StatusIllustration/StatusIllustration';

export interface StatusPanelProps {
  variant: StatusIllustrationVariant;
  eyebrow: string;
  title: string;
  description: ReactNode;
  /** Buttons. Stack full width on phones, sit side by side from `sm`. */
  actions?: ReactNode;
  /** Extra content under the actions, e.g. technical details. */
  children?: ReactNode;
  /**
   * Move focus to the title on mount. Use when the panel replaces content the
   * user was interacting with (error boundary), so screen readers announce it.
   */
  focusOnMount?: boolean;
}

/**
 * Full-page status screen: animated gauge illustration, eyebrow, h1 title,
 * description and actions, centered in the page area. Shared by the 404 page
 * and the route error boundary.
 */
export function StatusPanel({ variant, eyebrow, title, description, actions, children, focusOnMount = false }: StatusPanelProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusOnMount) titleRef.current?.focus();
  }, [focusOnMount]);

  return (
    <Box
      component="section"
      aria-labelledby="status-panel-title"
      sx={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: 1.5,
        py: { xs: 2, md: 4 },
        mx: 'auto',
        width: '100%',
        maxWidth: 560,
      }}
    >
      <Box sx={{ width: { xs: 200, sm: 240 }, mb: { xs: 2, sm: 3 } }}>
        <StatusIllustration variant={variant} />
      </Box>
      <Typography variant="eyebrow">{eyebrow}</Typography>
      <Typography
        ref={titleRef}
        id="status-panel-title"
        variant="h2"
        component="h1"
        tabIndex={focusOnMount ? -1 : undefined}
        sx={{
          fontSize: 'clamp(1.75rem, 2.4cqw + 1rem, 2.375rem)',
          letterSpacing: '-0.025em',
          lineHeight: 1.15,
          textWrap: 'balance',
          // Programmatic focus after a mouse click stays quiet; keyboard users get a ring.
          '&:focus:not(:focus-visible)': { outline: 'none' },
          '&:focus-visible': { outline: '2px solid currentColor', outlineOffset: 4, borderRadius: 1 },
        }}
      >
        {title}
      </Typography>
      <Typography variant="body1" color="text.secondary" component="div" sx={{ maxWidth: '46ch', textWrap: 'pretty' }}>
        {description}
      </Typography>
      {actions && (
        <Box
          sx={{
            mt: 2,
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: 'center',
            gap: 1.5,
            width: { xs: '100%', sm: 'auto' },
          }}
        >
          {actions}
        </Box>
      )}
      {children}
    </Box>
  );
}

export default StatusPanel;
