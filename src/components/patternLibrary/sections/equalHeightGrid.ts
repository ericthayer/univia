/**
 * Grid container style that stretches each item's card to the row height.
 * BezelCard's `sx` lands on its inner core, so the shell is targeted by class.
 */
export const equalHeightGrid = {
  '& > .MuiGrid-root': { display: 'flex' },
  '& > .MuiGrid-root > .BezelCard-shell': { flex: 1, minWidth: 0 },
} as const;
