import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { Link as RouterLink } from 'react-router-dom';

export interface MonitorEndedNoticeProps {
  /** What stays readable on this page. */
  message?: string;
}

const DEFAULT_MESSAGE =
  'Monitor is off for this account, so weekly scans have stopped. Your sites, scan history and Remediation Records stay here to read. Turn Monitor back on to scan and track fixes again.';

/** Shown in place of Monitor's actions once the account's plan has ended. */
export function MonitorEndedNotice({ message = DEFAULT_MESSAGE }: MonitorEndedNoticeProps) {
  return (
    <Alert
      severity="info"
      role="status"
      sx={{ borderRadius: 3 }}
      action={
        <Button component={RouterLink} to="/settings" color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }}>
          View plan
        </Button>
      }
    >
      {message}
    </Alert>
  );
}

export default MonitorEndedNotice;
