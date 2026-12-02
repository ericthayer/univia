import { FormEvent, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import { monitorFieldSx } from '../../monitor/monitorFieldSx';
import { redeemProgramCode } from '../../../services/programs.service';

export interface AdventClaimFormProps {
  campaign: string;
  /** Prefilled from the calendar's claim link. */
  initialCode?: string;
  /** Called with the membership's end date after a successful claim. */
  onClaimed: (expiresAt: string) => void;
}

/** One field: the prize code. Every rule (window, cap, one per account) is checked server-side. */
export function AdventClaimForm({ campaign, initialCode = '', onClaimed }: AdventClaimFormProps) {
  const [code, setCode] = useState(initialCode);
  const [fieldError, setFieldError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError('');
    if (code.trim().length < 4) {
      setFieldError('Enter the code from the calendar’s prize screen.');
      inputRef.current?.focus();
      return;
    }
    setFieldError('');
    setSaving(true);
    const result = await redeemProgramCode(campaign, code);
    setSaving(false);
    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }
    onClaimed(result.value);
  };

  return (
    <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5 }}>
      {submitError && (
        <Alert severity="error" role="alert">
          {submitError}
        </Alert>
      )}
      <TextField
        label="Prize code"
        value={code}
        onChange={(event) => setCode(event.target.value.toUpperCase())}
        inputRef={inputRef}
        error={Boolean(fieldError)}
        helperText={fieldError || 'Shown on the calendar’s prize screen after all 24 answers.'}
        autoComplete="off"
        required
        disabled={saving}
        slotProps={{ htmlInput: { maxLength: 40, autoCapitalize: 'characters', spellCheck: false } }}
        sx={monitorFieldSx}
      />
      <Box>
        <ArrowButton type="submit" disabled={saving}>
          {saving ? 'Claiming…' : 'Claim my free year'}
        </ArrowButton>
      </Box>
    </Box>
  );
}

export default AdventClaimForm;
