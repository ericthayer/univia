import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { TypographyProps } from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import Icon from '../../ui/Icon';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { surfaceTokens } from '../../../theme/tokens';
import { PatternEntry } from '../PatternEntry/PatternEntry';
import { PatternSection } from '../PatternSection/PatternSection';
import { equalHeightGrid } from './equalHeightGrid';

const COLOR_KEYS = ['primary', 'secondary', 'error', 'warning', 'info', 'success'] as const;
const TYPE_VARIANTS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'body1', 'body2', 'caption', 'button', 'eyebrow', 'metric'] as const;
const SPACING_STEPS = [
  ['0.5', 0.5],
  ['1', 1],
  ['2', 2],
  ['3', 3],
  ['4', 4],
  ['6', 6],
] as const;
const ICONS = [
  'home', 'dashboard', 'search', 'description', 'checklist', 'fact_check', 'assessment', 'analytics',
  'accessibility_new', 'speed', 'shield', 'verified_user', 'gavel', 'balance', 'mail', 'schedule',
  'history', 'settings', 'account_circle', 'people', 'share', 'file_download', 'picture_as_pdf', 'delete',
  'check_circle', 'warning', 'error', 'info', 'help', 'login', 'logout', 'open_in_new',
] as const;

const monoCaption = { fontFamily: 'monospace', color: 'text.secondary' } as const;

function Swatch({ color, height }: { color: string; height: number }) {
  return <Box sx={{ height, bgcolor: color, borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }} data-color={color} />;
}

export function FoundationsSection() {
  const theme = useTheme();
  const shapes = [
    { label: 'Card', token: 'shellRadius', value: surfaceTokens.shellRadius, height: 64 },
    { label: 'Control', token: 'controlRadius', value: surfaceTokens.controlRadius, height: 48 },
    { label: 'Chip / pill', token: '999px', value: 999, height: 32 },
  ];

  return (
    <PatternSection id="foundations">
      <PatternEntry id="color-palette">
        <Grid container spacing={2} sx={equalHeightGrid}>
          {COLOR_KEYS.map((name) => {
            const palette = theme.palette[name];
            return (
              <Grid size={{ xs: 6, sm: 4, lg: 2 }} key={name}>
                <BezelCard padding="sm" sx={{ height: '100%', gap: 1 }} data-testid={`color-${name}`}>
                  <Typography variant="subtitle2" sx={{ textTransform: 'capitalize' }}>{name}</Typography>
                  <Swatch color={palette.main} height={48} />
                  <Typography variant="caption" sx={monoCaption}>{palette.main}</Typography>
                  <Stack direction="row" gap={1}>
                    <Box sx={{ flex: 1 }}><Swatch color={palette.light} height={24} /></Box>
                    <Box sx={{ flex: 1 }}><Swatch color={palette.dark} height={24} /></Box>
                  </Stack>
                  <Typography variant="caption" sx={monoCaption}>light / dark</Typography>
                </BezelCard>
              </Grid>
            );
          })}
        </Grid>
      </PatternEntry>

      <PatternEntry id="typography-scale" guidance="Scores and counts always use tabular numerals.">
        <BezelCard padding="none" sx={{ overflow: 'hidden' }}>
          {TYPE_VARIANTS.map((variant, index) => {
            const style = theme.typography[variant];
            const sample = variant === 'metric' ? '94%' : 'Accessible by default';
            return (
              <Box
                key={variant}
                data-testid={`typography-${variant}`}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '120px minmax(0, 1fr)' },
                  alignItems: 'baseline',
                  gap: { xs: 0.5, md: 3 },
                  px: { xs: 2, sm: 3 },
                  py: 2,
                  borderTop: index === 0 ? 'none' : '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Typography variant="caption" sx={monoCaption}>
                  {variant}
                  <Box component="span" sx={{ display: 'block' }}>
                    {String(style.fontSize ?? '')} / {String(style.fontWeight ?? '')}
                  </Box>
                </Typography>
                <Typography
                  variant={variant as TypographyProps['variant']}
                  component="p"
                  sx={{ m: 0, overflowWrap: 'anywhere' }}
                >
                  {sample}
                </Typography>
              </Box>
            );
          })}
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="spacing-scale" guidance="Use theme.spacing(n) for local gaps. Apply publicSectionGap once between major public sections and heroPadding above and below the homepage introduction. PageCanvas with publicPage supplies the final gap before the footer.">
        <BezelCard>
          <Stack direction="row" gap={3} flexWrap="wrap" alignItems="flex-end">
            {SPACING_STEPS.map(([label, step]) => (
              <Stack key={label} gap={1} alignItems="center" data-testid={`spacing-${label}`}>
                <Box sx={{ width: theme.spacing(step), height: theme.spacing(step), bgcolor: 'text.primary', borderRadius: 0.5 }} />
                <Typography variant="caption" sx={monoCaption}>
                  {label} · {theme.spacing(step)}
                </Typography>
              </Stack>
            ))}
          </Stack>
        </BezelCard>
      </PatternEntry>

      <PatternEntry
        id="shape-tokens"
        guidance={`Contained and outlined buttons render ${surfaceTokens.controlHeightMobile}px tall on phones, whatever their size prop.`}
      >
        <Grid container spacing={2} sx={equalHeightGrid}>
          {shapes.map((shape) => (
            <Grid size={{ xs: 12, sm: 4 }} key={shape.token}>
              <BezelCard sx={{ height: '100%', gap: 1.5 }}>
                <Box
                  sx={{
                    height: shape.height,
                    borderRadius: `${shape.value}px`,
                    border: '2px solid',
                    borderColor: 'text.primary',
                  }}
                />
                <Typography variant="subtitle2">{shape.label}</Typography>
                <Typography variant="caption" sx={monoCaption}>
                  {shape.token}
                  {shape.value !== 999 && ` · ${shape.value}px`}
                </Typography>
              </BezelCard>
            </Grid>
          ))}
        </Grid>
      </PatternEntry>

      <PatternEntry id="icons" guidance="Decorative icons are aria-hidden; icon-only buttons need an aria-label.">
        <BezelCard>
          <Box
            component="ul"
            sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 1 }}
          >
            {ICONS.map((name) => (
              <Box component="li" key={name} data-testid={`icon-${name}`} sx={{ py: 1.5, textAlign: 'center', minWidth: 0 }}>
                <Icon name={name} style={{ fontSize: 24 }} aria-hidden />
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, overflowWrap: 'anywhere' }}>
                  {name}
                </Typography>
              </Box>
            ))}
          </Box>
        </BezelCard>
      </PatternEntry>
    </PatternSection>
  );
}

export default FoundationsSection;
