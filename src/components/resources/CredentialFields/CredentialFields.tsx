import type { HTMLAttributes } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { CredentialKind, ListingCategory } from '../../../types';
import {
  CATEGORY_CREDENTIALS,
  CREDENTIAL_IDENTIFIER_LABELS,
  CREDENTIAL_LABELS,
  US_STATES,
} from '../../../config/directoryConfig';
import { controlRadius } from '../../../theme/tokens';
import { monitorFieldSx } from '../../monitor/monitorFieldSx';
import { newCredential, type CredentialDraft, type CredentialRowError } from '../listingForm';

const MAX_CREDENTIALS = 6;
const STATE_CODES = Object.keys(US_STATES).sort((a, b) => US_STATES[a].localeCompare(US_STATES[b]));

export interface CredentialFieldsProps {
  category: ListingCategory;
  credentials: CredentialDraft[];
  onChange: (credentials: CredentialDraft[]) => void;
  /** Error for the list as a whole (for example, no bar admission). */
  error?: string;
  /** Errors per row, keyed by CredentialDraft.key. */
  rowErrors?: Record<string, CredentialRowError>;
  disabled?: boolean;
}

/** Repeatable credential rows: kind, identifier, plus state (bar) or link (portfolio). */
export function CredentialFields({ category, credentials, onChange, error, rowErrors = {}, disabled = false }: CredentialFieldsProps) {
  const kinds = CATEGORY_CREDENTIALS[category];

  const update = (key: string, patch: Partial<CredentialDraft>) =>
    onChange(credentials.map((credential) => (credential.key === key ? { ...credential, ...patch } : credential)));

  return (
    <Box component="fieldset" id="listing-credentials" tabIndex={-1} aria-describedby="credentials-help" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
      <Typography component="legend" variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
        Credentials
      </Typography>
      <Typography id="credentials-help" variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {category === 'ada_attorney'
          ? 'We look up each bar admission with the state bar before listing you.'
          : 'We confirm IAAP certifications with IAAP and open every portfolio link. Only checked credentials are shown.'}
      </Typography>
      <Box sx={{ display: 'grid', gap: 2 }}>
      {error && (
        <Typography role="alert" variant="body2" color="error">
          {error}
        </Typography>
      )}
      {credentials.map((credential, index) => {
        const rowError = rowErrors[credential.key];
        const errorFor = (field: CredentialRowError['field']) => (rowError?.field === field ? rowError.message : undefined);
        const focusKey = (field: CredentialRowError['field']) => ({ 'data-credential-key': `${credential.key}:${field}` });
        const label = `Credential ${index + 1}`;
        return (
          <Box
            key={credential.key}
            role="group"
            aria-label={label}
            sx={{
              display: 'grid',
              gap: 1.5,
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 12rem) minmax(0, 1fr) minmax(0, 12rem)' },
              alignItems: 'start',
            }}
          >
            <TextField
              select
              label="Type"
              value={credential.kind}
              onChange={(event) => update(credential.key, { kind: event.target.value as CredentialKind })}
              disabled={disabled}
              sx={monitorFieldSx}
            >
              {kinds.map((kind) => (
                <MenuItem key={kind} value={kind}>
                  {CREDENTIAL_LABELS[kind]}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label={CREDENTIAL_IDENTIFIER_LABELS[credential.kind]}
              value={credential.identifier}
              onChange={(event) => update(credential.key, { identifier: event.target.value })}
              error={Boolean(errorFor('identifier'))}
              helperText={errorFor('identifier')}
              disabled={disabled}
              slotProps={{ htmlInput: { maxLength: 120, ...focusKey('identifier') } }}
              sx={monitorFieldSx}
            />
            {credential.kind === 'bar' ? (
              <TextField
                select
                label="State of admission"
                value={credential.jurisdiction}
                onChange={(event) => update(credential.key, { jurisdiction: event.target.value })}
                error={Boolean(errorFor('jurisdiction'))}
                helperText={errorFor('jurisdiction')}
                disabled={disabled}
                slotProps={{ select: { SelectDisplayProps: focusKey('jurisdiction') as HTMLAttributes<HTMLDivElement> } }}
                sx={monitorFieldSx}
              >
                {STATE_CODES.map((code) => (
                  <MenuItem key={code} value={code}>
                    {US_STATES[code]}
                  </MenuItem>
                ))}
              </TextField>
            ) : (
              <TextField
                label={credential.kind === 'portfolio' ? 'Link' : 'Link (optional)'}
                placeholder="https://"
                value={credential.url}
                onChange={(event) => update(credential.key, { url: event.target.value })}
                error={Boolean(errorFor('url'))}
                helperText={errorFor('url')}
                disabled={disabled}
                slotProps={{ htmlInput: { inputMode: 'url', maxLength: 200, ...focusKey('url') } }}
                sx={monitorFieldSx}
              />
            )}
            {credentials.length > 1 && (
              <Box sx={{ gridColumn: '1 / -1' }}>
                <Button
                  variant="text"
                  onClick={() => onChange(credentials.filter((item) => item.key !== credential.key))}
                  disabled={disabled}
                  sx={{ borderRadius: controlRadius, minHeight: 44, px: 1.5 }}
                >
                  Remove {label.toLowerCase()}
                </Button>
              </Box>
            )}
          </Box>
        );
      })}
      {credentials.length < MAX_CREDENTIALS && (
        <Box>
          <Button
            variant="outlined"
            onClick={() => onChange([...credentials, newCredential(kinds[0])])}
            disabled={disabled}
            sx={{ borderRadius: controlRadius, minHeight: 44 }}
          >
            Add another credential
          </Button>
        </Box>
      )}
      </Box>
    </Box>
  );
}

export default CredentialFields;
