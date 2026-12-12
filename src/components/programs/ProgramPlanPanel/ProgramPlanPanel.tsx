import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router-dom';
import Icon from '../../ui/Icon';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import { TonePill } from '../../ui/TonePill/TonePill';
import { ROUTE_PATHS } from '../../../config/navigation';
import type { ProgramStatus } from '../../../services/programs.service';
import { describeProgramPlan } from './describeProgramPlan';

export interface ProgramPlanPanelProps {
  status: ProgramStatus | null;
  /** Show a program that ran out. Off when the account has moved to another paid plan since. */
  includeEnded?: boolean;
  /** The account returns to Free when the membership ends (no paid subscription). */
  lapsesToFree?: boolean;
}

/** Plan card add-on for free-program members: program name, end date and when renewal opens. */
export function ProgramPlanPanel({ status, includeEnded = true, lapsesToFree = false }: ProgramPlanPanelProps) {
  const summary = status ? describeProgramPlan(status, { includeEnded, lapsesToFree }) : null;
  if (!summary) return null;

  return (
    <Box sx={{ mt: 3, display: 'grid', gap: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
        <Typography variant="eyebrow" component="p">
          {summary.name} plan
        </Typography>
        <TonePill tone={summary.tone} dot>
          {summary.pill}
        </TonePill>
      </Box>
      <Typography variant="body2">{summary.ends}</Typography>
      <Typography variant="body2" color="text.secondary">
        {summary.renewal}
      </Typography>
      {summary.action && (
        <Box sx={{ mt: 1 }}>
          <ArrowButton variant="outlined" component={RouterLink} to={ROUTE_PATHS.PROGRAMS} startIcon={<Icon name="schedule" />}>
            {summary.action}
          </ArrowButton>
        </Box>
      )}
    </Box>
  );
}

export default ProgramPlanPanel;
