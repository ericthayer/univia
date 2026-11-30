import { FormEvent, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import { monitorFieldSx } from '../../monitor/monitorFieldSx';
import { submitOrganizationApplication, type OrgType } from '../../../services/programs.service';

export interface OrganizationApplicationFormProps {
  /** Called after the application is saved for review. */
  onSubmitted: () => void;
  /** The signed-in account's email, shown so applicants know what we compare. */
  accountEmail?: string;
  submitLabel?: string;
}

interface FieldErrors {
  orgName?: string;
  website?: string;
  ein?: string;
  role?: string;
}

const WEBSITE = /^(https?:\/\/)?(www\.)?([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i;

/**
 * Nonprofit & School plan: goes to an admin, who checks the EIN in the IRS
 * Tax Exempt Organization Search (or the school in the NCES search) and
 * whether the applicant's email matches the website.
 */
export function OrganizationApplicationForm({ onSubmitted, accountEmail, submitLabel = 'Submit application' }: OrganizationApplicationFormProps) {
  const [orgType, setOrgType] = useState<OrgType>('nonprofit');
  const [orgName, setOrgName] = useState('');
  const [website, setWebsite] = useState('');
  const [ein, setEin] = useState('');
  const [role, setRole] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const refs = {
    orgName: useRef<HTMLInputElement>(null),
    website: useRef<HTMLInputElement>(null),
    ein: useRef<HTMLInputElement>(null),
    role: useRef<HTMLInputElement>(null),
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError('');
    const einDigits = ein.replace(/[\s-]/g, '');
    const next: FieldErrors = {};
    if (orgName.trim().length < 2) next.orgName = 'Enter the organization’s legal name.';
    if (!WEBSITE.test(website.trim())) next.website = 'Enter the organization’s website, like example.org.';
    if ((orgType === 'nonprofit' || einDigits) && !/^\d{9}$/.test(einDigits)) next.ein = 'Enter the 9-digit EIN, like 12-3456789.';
    if (role.trim().length < 2) next.role = 'Tell us your role, like executive director.';
    setErrors(next);
    const first = (Object.keys(refs) as Array<keyof FieldErrors>).find((key) => next[key]);
    if (first) {
      refs[first].current?.focus();
      return;
    }

    setSaving(true);
    const result = await submitOrganizationApplication({ orgType, orgName, website, ein, role, note });
    setSaving(false);
    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }
    onSubmitted();
  };

  return (
    <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5 }} aria-describedby="org-form-help">
      <Typography id="org-form-help" variant="body2" color="text.secondary">
        We review every application by hand.
        {accountEmail ? ` Applying from an address at the organization’s domain (you are signed in as ${accountEmail}) makes review faster.` : ''}
      </Typography>
      {submitError && (
        <Alert severity="error" role="alert">
          {submitError}
        </Alert>
      )}
      <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
        <Typography component="legend" variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
          Organization type
        </Typography>
        <RadioGroup row value={orgType} onChange={(event) => setOrgType(event.target.value as OrgType)} name="org-type">
          <FormControlLabel value="nonprofit" control={<Radio disabled={saving} />} label="Nonprofit (501(c)(3) or similar)" />
          <FormControlLabel value="school" control={<Radio disabled={saving} />} label="School, district or library" />
        </RadioGroup>
      </Box>
      <TextField
        label="Organization name"
        value={orgName}
        onChange={(event) => setOrgName(event.target.value)}
        inputRef={refs.orgName}
        error={Boolean(errors.orgName)}
        helperText={errors.orgName}
        autoComplete="organization"
        required
        disabled={saving}
        slotProps={{ htmlInput: { maxLength: 160 } }}
        sx={monitorFieldSx}
      />
      <TextField
        label="Website"
        placeholder="example.org"
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        inputRef={refs.website}
        error={Boolean(errors.website)}
        helperText={errors.website}
        autoComplete="url"
        required
        disabled={saving}
        slotProps={{ htmlInput: { inputMode: 'url', maxLength: 200 } }}
        sx={monitorFieldSx}
      />
      <TextField
        label={orgType === 'nonprofit' ? 'EIN' : 'EIN (optional)'}
        placeholder="12-3456789"
        value={ein}
        onChange={(event) => setEin(event.target.value)}
        inputRef={refs.ein}
        error={Boolean(errors.ein)}
        helperText={errors.ein ?? (orgType === 'nonprofit' ? 'US nonprofits only for now. We look it up in the IRS Tax Exempt Organization Search.' : 'Public schools can leave this blank.')}
        required={orgType === 'nonprofit'}
        disabled={saving}
        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 10 } }}
        sx={monitorFieldSx}
      />
      <TextField
        label="Your role"
        placeholder="Executive director, IT coordinator"
        value={role}
        onChange={(event) => setRole(event.target.value)}
        inputRef={refs.role}
        error={Boolean(errors.role)}
        helperText={errors.role}
        autoComplete="organization-title"
        required
        disabled={saving}
        slotProps={{ htmlInput: { maxLength: 80 } }}
        sx={monitorFieldSx}
      />
      <TextField
        label="Anything we should know (optional)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        helperText={`${note.length}/500`}
        multiline
        minRows={3}
        disabled={saving}
        slotProps={{ htmlInput: { maxLength: 500 } }}
        sx={monitorFieldSx}
      />
      <Box>
        <ArrowButton type="submit" disabled={saving}>
          {saving ? 'Submitting…' : submitLabel}
        </ArrowButton>
      </Box>
    </Box>
  );
}

export default OrganizationApplicationForm;
