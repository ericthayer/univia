import { FormEvent, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import { monitorFieldSx } from '../../monitor/monitorFieldSx';
import { isAcademicEmail, isValidWebsite, startEducatorApplication } from '../../../services/programs.service';

export interface EducatorApplicationFormProps {
  /** Called after the confirmation email is queued. */
  onSubmitted: () => void;
  /** Label for the submit button; renewals say "Renew". */
  submitLabel?: string;
}

interface FieldErrors {
  schoolEmail?: string;
  schoolName?: string;
  schoolWebsite?: string;
  role?: string;
}

const EMAIL = /^[^@\s]+@([a-z0-9-]+\.)+[a-z]{2,}$/i;

/**
 * Education plan: we email a confirmation link to the school address. School
 * domains (.edu, .k12, .ac.uk and similar) are approved once confirmed; other
 * domains need the school's website and are reviewed by hand.
 */
export function EducatorApplicationForm({ onSubmitted, submitLabel = 'Send confirmation email' }: EducatorApplicationFormProps) {
  const [schoolEmail, setSchoolEmail] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [schoolWebsite, setSchoolWebsite] = useState('');
  const [role, setRole] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const refs = {
    schoolEmail: useRef<HTMLInputElement>(null),
    schoolName: useRef<HTMLInputElement>(null),
    schoolWebsite: useRef<HTMLInputElement>(null),
    role: useRef<HTMLInputElement>(null),
  };

  const validEmail = EMAIL.test(schoolEmail.trim());
  const needsWebsite = validEmail && !isAcademicEmail(schoolEmail);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError('');
    const next: FieldErrors = {};
    if (!validEmail) next.schoolEmail = 'Enter your school email address.';
    if (schoolName.trim().length < 2) next.schoolName = 'Enter your school’s name.';
    if (needsWebsite && !schoolWebsite.trim()) next.schoolWebsite = 'Add your school’s website so we can match the address.';
    else if (schoolWebsite.trim() && !isValidWebsite(schoolWebsite)) next.schoolWebsite = 'Enter the school’s website, like school.org.';
    if (role.trim().length < 2) next.role = 'Tell us your role, like teacher or student.';
    setErrors(next);
    const first = (Object.keys(refs) as Array<keyof FieldErrors>).find((key) => next[key]);
    if (first) {
      refs[first].current?.focus();
      return;
    }

    setSaving(true);
    const result = await startEducatorApplication({ schoolEmail, schoolName, schoolWebsite, role });
    setSaving(false);
    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }
    onSubmitted();
  };

  return (
    <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5 }} aria-describedby="educator-form-help">
      <Typography id="educator-form-help" variant="body2" color="text.secondary">
        We send a link to your school email. It can be different from the email you sign in with.
      </Typography>
      {submitError && (
        <Alert severity="error" role="alert">
          {submitError}
        </Alert>
      )}
      <TextField
        label="School email"
        type="email"
        value={schoolEmail}
        onChange={(event) => setSchoolEmail(event.target.value)}
        inputRef={refs.schoolEmail}
        error={Boolean(errors.schoolEmail)}
        helperText={
          errors.schoolEmail ??
          (needsWebsite
            ? 'Not a school domain we recognize. We will review it by hand after you confirm it.'
            : 'For example name@school.edu or name@district.k12.ca.us')
        }
        autoComplete="email"
        required
        disabled={saving}
        slotProps={{ htmlInput: { inputMode: 'email', maxLength: 254 } }}
        sx={monitorFieldSx}
      />
      <TextField
        label="School name"
        value={schoolName}
        onChange={(event) => setSchoolName(event.target.value)}
        inputRef={refs.schoolName}
        error={Boolean(errors.schoolName)}
        helperText={errors.schoolName}
        autoComplete="organization"
        required
        disabled={saving}
        slotProps={{ htmlInput: { maxLength: 160 } }}
        sx={monitorFieldSx}
      />
      <TextField
        label={needsWebsite ? 'School website' : 'School website (optional)'}
        placeholder="school.org"
        value={schoolWebsite}
        onChange={(event) => setSchoolWebsite(event.target.value)}
        inputRef={refs.schoolWebsite}
        error={Boolean(errors.schoolWebsite)}
        helperText={errors.schoolWebsite}
        autoComplete="url"
        required={needsWebsite}
        disabled={saving}
        slotProps={{ htmlInput: { inputMode: 'url', maxLength: 200 } }}
        sx={monitorFieldSx}
      />
      <TextField
        label="Your role"
        placeholder="Teacher, student, staff"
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
      <Typography variant="body2" color="text.secondary">
        The Education plan is for teaching, learning and school projects, not commercial sites.
      </Typography>
      <Box>
        <ArrowButton type="submit" disabled={saving}>
          {saving ? 'Sending…' : submitLabel}
        </ArrowButton>
      </Box>
    </Box>
  );
}

export default EducatorApplicationForm;
