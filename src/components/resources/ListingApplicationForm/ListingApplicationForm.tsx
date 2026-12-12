import { useRef, useState, type ComponentProps, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { ListingCategory } from '../../../types';
import { ArrowButton } from '../../ui/ArrowButton/ArrowButton';
import { monitorFieldSx } from '../../monitor/monitorFieldSx';
import { CATEGORY_ORDER, CATEGORY_SERVICES, LISTING_CATEGORIES, attestationsFor, serviceLabel } from '../../../config/directoryConfig';
import { submitListing, type ListingStatus } from '../../../services/directory.service';
import { CredentialFields } from '../CredentialFields/CredentialFields';
import { CheckboxGroupField } from '../CheckboxGroupField/CheckboxGroupField';
import {
  changeCategory,
  hasErrors,
  toSubmission,
  validateDraft,
  type ListingDraft,
  type ListingErrors,
} from '../listingForm';

export interface ListingApplicationFormProps {
  initial: ListingDraft;
  /** Called with the listing's status after it is saved. */
  onSubmitted: (status: ListingStatus) => void;
  submitLabel?: string;
}

// Visual order of the fields, for focusing the first error.
const FIELD_ORDER = ['name', 'website', 'contactEmail', 'description', 'states', 'services', 'languages', 'credentials', 'attested'] as const;
const gridSx = { display: 'grid', gap: 2.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } } as const;

/** Apply to the directory, or edit an existing listing. Every listing is checked by hand before it shows. */
export function ListingApplicationForm({ initial, onSubmitted, submitLabel = 'Submit for review' }: ListingApplicationFormProps) {
  const [draft, setDraft] = useState<ListingDraft>(initial);
  const [errors, setErrors] = useState<ListingErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const attestations = attestationsFor(draft.category);

  const set = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  const focusFirstError = (next: ListingErrors) => {
    const form = formRef.current;
    if (!form) return;
    // Rows are in on-screen order because draft.credentials is.
    const rowKey = draft.credentials.find((credential) => next.credentialRows?.[credential.key])?.key;
    const field = FIELD_ORDER.find((key) => next[key] || (key === 'credentials' && rowKey));
    if (!field) return;
    const target =
      field === 'credentials' && rowKey && !next.credentials
        ? form.querySelector<HTMLElement>(`[data-credential-key="${rowKey}:${next.credentialRows![rowKey].field}"]`)
        : form.querySelector<HTMLElement>(`[name="${field}"], #listing-${field}`);
    target?.focus();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError('');
    const next = validateDraft(draft, attestations.map((item) => item.id));
    setErrors(next);
    if (hasErrors(next)) {
      focusFirstError(next);
      return;
    }
    setSaving(true);
    const result = await submitListing(toSubmission(draft));
    setSaving(false);
    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }
    onSubmitted(result.value);
  };

  const text = (field: keyof ListingDraft & string, label: string, extra: Partial<ComponentProps<typeof TextField>> = {}) => (
    <TextField
      {...extra}
      label={label}
      name={field}
      value={draft[field] as string}
      onChange={(event) => set(field, event.target.value as never)}
      error={Boolean(errors[field as keyof ListingErrors])}
      helperText={(errors[field as keyof ListingErrors] as string | undefined) ?? extra.helperText}
      disabled={saving}
      sx={monitorFieldSx}
    />
  );

  return (
    <Box component="form" ref={formRef} noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 3 }}>
      {submitError && (
        <Alert severity="error" role="alert">
          {submitError}
        </Alert>
      )}

      <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
        <Typography component="legend" variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
          What you do
        </Typography>
        <RadioGroup
          value={draft.category}
          onChange={(event) => setDraft((current) => changeCategory(current, event.target.value as ListingCategory))}
          name="category"
        >
          {CATEGORY_ORDER.map((category) => (
            <FormControlLabel key={category} value={category} control={<Radio disabled={saving} />} label={LISTING_CATEGORIES[category].label} />
          ))}
        </RadioGroup>
      </Box>

      <Box sx={gridSx}>
        {text('name', 'Name or firm', { required: true, autoComplete: 'name', slotProps: { htmlInput: { maxLength: 120 } } })}
        {text('organization', 'Firm or company (optional)', { autoComplete: 'organization', slotProps: { htmlInput: { maxLength: 120 } } })}
        {text('website', 'Website', { required: true, placeholder: 'example.com', autoComplete: 'url', slotProps: { htmlInput: { inputMode: 'url', maxLength: 200 } } })}
        {text('contactEmail', 'Public contact email (optional)', { type: 'email', autoComplete: 'email', slotProps: { htmlInput: { maxLength: 254 } } })}
        {text('phone', 'Phone (optional)', { type: 'tel', autoComplete: 'tel', slotProps: { htmlInput: { maxLength: 40 } } })}
        {text('location', 'City and state (optional)', { placeholder: 'Austin, TX', slotProps: { htmlInput: { maxLength: 120 } } })}
      </Box>

      {text('description', 'What you help with', {
        required: true,
        multiline: true,
        minRows: 3,
        helperText: `${draft.description.trim().length}/500. Plain language for a small business owner.`,
        slotProps: { htmlInput: { maxLength: 500 } },
      })}

      <Box sx={gridSx}>
        {text('states', 'States you serve', { placeholder: 'CA, NV', helperText: 'Two-letter codes, separated by commas.' })}
        <FormControlLabel
          control={<Checkbox checked={draft.remote} onChange={(event) => set('remote', event.target.checked)} disabled={saving} />}
          label="I also work remotely, anywhere in the US"
          sx={{ alignSelf: 'center' }}
        />
      </Box>

      <CheckboxGroupField
        id="listing-services"
        legend="Services"
        options={CATEGORY_SERVICES[draft.category].map((service) => ({ value: service, label: serviceLabel(service) }))}
        value={draft.services}
        onChange={(value) => set('services', value)}
        error={errors.services}
        disabled={saving}
      />

      <Box sx={gridSx}>
        {text('languages', 'Languages other than English (optional)', { placeholder: 'Spanish, Mandarin', helperText: 'Separated by commas.' })}
        {text('pricingNote', 'Pricing note (optional)', { placeholder: 'Free 30-minute consult', slotProps: { htmlInput: { maxLength: 160 } } })}
      </Box>
      <FormControlLabel
        control={<Checkbox checked={draft.proBono} onChange={(event) => set('proBono', event.target.checked)} disabled={saving} />}
        label="I offer pro bono or reduced-cost help to qualifying small businesses"
      />

      <CredentialFields
        category={draft.category}
        credentials={draft.credentials}
        onChange={(credentials) => set('credentials', credentials)}
        error={errors.credentials}
        rowErrors={errors.credentialRows}
        disabled={saving}
      />

      <CheckboxGroupField
        id="listing-attested"
        legend="Listing terms"
        options={attestations.map((item) => ({ value: item.id, label: item.label }))}
        value={draft.attested}
        onChange={(value) => set('attested', value)}
        error={errors.attested}
        disabled={saving}
        layout="stack"
      />

      <Box>
        <ArrowButton type="submit" disabled={saving}>
          {saving ? 'Submitting…' : submitLabel}
        </ArrowButton>
      </Box>
    </Box>
  );
}

export default ListingApplicationForm;
