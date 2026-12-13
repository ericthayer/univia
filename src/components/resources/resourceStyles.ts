import type { Theme } from '@mui/material/styles';
import type { SystemStyleObject } from '@mui/system';

/** Tinted icon well shared by the resources cards (matches HelpCategoryCard). */
export const iconCircleSx =
  (size: number) =>
  (): SystemStyleObject<Theme> => ({
    width: size,
    height: size,
    borderRadius: '50%',
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    bgcolor: 'action.hover',
    color: 'text.primary',
    fontSize: '1.25rem',
  });
