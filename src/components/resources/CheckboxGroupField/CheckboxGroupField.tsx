import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Typography from '@mui/material/Typography';

export interface CheckboxOption {
  value: string;
  label: string;
}

export interface CheckboxGroupFieldProps {
  /** Used for ids; must be unique on the page. */
  id: string;
  legend: string;
  options: CheckboxOption[];
  value: string[];
  onChange: (value: string[]) => void;
  description?: string;
  error?: string;
  disabled?: boolean;
  /** Lay options out in columns (short labels) or stacked (sentences). */
  layout?: 'columns' | 'stack';
}

/** A fieldset of checkboxes with a legend, optional help and an inline error. */
export function CheckboxGroupField({
  id,
  legend,
  options,
  value,
  onChange,
  description,
  error,
  disabled = false,
  layout = 'columns',
}: CheckboxGroupFieldProps) {
  const describedBy = [description && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const toggle = (option: string, checked: boolean) =>
    onChange(checked ? [...value, option] : value.filter((item) => item !== option));

  return (
    <Box component="fieldset" id={id} tabIndex={-1} aria-describedby={describedBy} sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
      <Typography component="legend" variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
        {legend}
      </Typography>
      {description && (
        <Typography id={`${id}-help`} variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {description}
        </Typography>
      )}
      <Box
        sx={
          layout === 'columns'
            ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 15rem), 1fr))', columnGap: 2 }
            : { display: 'grid', gap: 1 }
        }
      >
        {options.map((option) => (
          <FormControlLabel
            key={option.value}
            control={
              <Checkbox
                checked={value.includes(option.value)}
                onChange={(event) => toggle(option.value, event.target.checked)}
                disabled={disabled}
              />
            }
            label={option.label}
            sx={layout === 'stack' ? { alignItems: 'flex-start', '& .MuiCheckbox-root': { mt: -0.75 } } : undefined}
          />
        ))}
      </Box>
      {error && (
        <Typography id={`${id}-error`} role="alert" variant="body2" color="error" sx={{ mt: 0.5 }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}

export default CheckboxGroupField;
