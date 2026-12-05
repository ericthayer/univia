import { useId, useRef, useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { dialogPaperSx } from '../../checklist/dialogPaperSx';
import { srOnly } from '../../ui/srOnly';
import {
  DELETE_CONFIRM_WORD,
  DeleteAccountError,
  deleteMyAccount,
  describeDeleteAccountError,
} from '../../../services/account.service';
import { controlRadius } from '../../../theme/tokens';

export interface DeleteAccountDialogProps {
  open: boolean;
  /**
   * Paid Monitor state. 'active' and 'unknown' (the read failed) both show the
   * immediate-cancellation warning, so a paying account is never surprised.
   */
  subscription?: SubscriptionNotice;
  onClose: () => void;
  /** Called from the success state's Done button, after the account is gone. */
  onDeleted: () => void;
}

type Phase = 'confirm' | 'deleting' | 'deleted';

export type SubscriptionNotice = 'active' | 'unknown' | 'none';

const CANCEL_NOTICE: Readonly<Record<Exclude<SubscriptionNotice, 'none'>, string>> = {
  active: 'Your Monitor subscription is cancelled immediately, with no refund for the rest of the billing period.',
  unknown: 'If you have a Monitor subscription, it is cancelled immediately, with no refund for the rest of the billing period.',
};

const DELETED_ITEMS = [
  'Site audits and saved reports',
  'Demand letters, uploaded files and share links',
  'Monitor sites, scan history and Remediation Records',
  'Free program plans and alert settings',
] as const;

const fieldSx = {
  mt: 2.5,
  '& .MuiOutlinedInput-root': { borderRadius: controlRadius, minHeight: 48 },
} as const;

/**
 * Typed-confirmation dialog for permanent account deletion.
 * Spec: docs/specs/account-deletion/SPEC.md
 */
export function DeleteAccountDialog({ open, subscription = 'none', onClose, onDeleted }: DeleteAccountDialogProps) {
  const id = useId();
  const confirmInput = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>('confirm');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);

  const matches = typed.trim() === DELETE_CONFIRM_WORD;
  const busy = phase === 'deleting';

  const close = () => {
    if (busy || phase === 'deleted') return;
    setTyped('');
    setError(null);
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!matches || busy) return;
    setPhase('deleting');
    setError(null);
    try {
      await deleteMyAccount();
      setPhase('deleted');
    } catch (err) {
      setError(describeDeleteAccountError(err instanceof DeleteAccountError ? err.code : 'unavailable'));
      setPhase('confirm');
      // The field was disabled while deleting, so focus fell away: bring it back.
      requestAnimationFrame(() => confirmInput.current?.focus());
    }
  };

  if (phase === 'deleted') {
    return (
      <Dialog
        open={open}
        aria-labelledby={`${id}-done-title`}
        aria-describedby={`${id}-done-description`}
        slotProps={{ paper: { sx: dialogPaperSx } }}
      >
        <DialogTitle id={`${id}-done-title`}>Account deleted</DialogTitle>
        <DialogContent>
          <DialogContentText id={`${id}-done-description`} role="status">
            Your account and its data have been permanently deleted. You’ll be signed out now.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button variant="contained" onClick={onDeleted} autoFocus sx={{ minHeight: 44 }}>
            Done
          </Button>
        </DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      slotProps={{ paper: { sx: dialogPaperSx } }}
    >
      <DialogTitle id={`${id}-title`}>Delete your account?</DialogTitle>
      <Box component="form" onSubmit={submit} noValidate aria-busy={busy} sx={{ display: 'contents' }}>
      <Box role="status" aria-live="polite" sx={srOnly}>
        {busy ? 'Deleting your account. This can take a few seconds.' : ''}
      </Box>
      <DialogContent>
        <Box id={`${id}-description`}>
          <DialogContentText component="p">This permanently deletes your account and everything in it:</DialogContentText>
          <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5, color: 'text.secondary', display: 'grid', gap: 0.5 }}>
            {DELETED_ITEMS.map((item) => (
              <Typography component="li" variant="body2" key={item}>
                {item}
              </Typography>
            ))}
          </Box>
          {subscription !== 'none' && (
            <Alert severity="warning" role="note" sx={{ mt: 2, borderRadius: 3 }}>
              {CANCEL_NOTICE[subscription]}
            </Alert>
          )}
          <DialogContentText component="p" sx={{ mt: 2 }}>
            This can’t be undone.
          </DialogContentText>
        </Box>

        {error && (
          <Alert severity="error" role="alert" sx={{ mt: 2, borderRadius: 3 }}>
            {error}
          </Alert>
        )}

        <TextField
          autoFocus
          fullWidth
          label={`Type ${DELETE_CONFIRM_WORD} to confirm`}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          disabled={busy}
          autoComplete="off"
          inputRef={confirmInput}
          slotProps={{ htmlInput: { autoCapitalize: 'characters', spellCheck: false } }}
          sx={fieldSx}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button onClick={close} disabled={busy} sx={{ minHeight: 44 }}>
          Cancel
        </Button>
        <Button type="submit" variant="contained" color="error" disabled={!matches || busy} sx={{ minHeight: 44 }}>
          {busy ? 'Deleting…' : 'Delete account'}
        </Button>
      </DialogActions>
      </Box>
    </Dialog>
  );
}

export default DeleteAccountDialog;
