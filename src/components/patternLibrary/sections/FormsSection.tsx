import { useState } from 'react';
import Checkbox from '@mui/material/Checkbox';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormLabel from '@mui/material/FormLabel';
import Grid from '@mui/material/Grid';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import Icon from '../../ui/Icon';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { SegmentedToggleGroup } from '../../ui/SegmentedToggleGroup/SegmentedToggleGroup';
import { PatternEntry } from '../PatternEntry/PatternEntry';
import { PatternSection } from '../PatternSection/PatternSection';

export function FormsSection() {
  const [frequency, setFrequency] = useState('weekly');
  const [alerts, setAlerts] = useState(true);
  const [plan, setPlan] = useState('monthly');
  const [digest, setDigest] = useState(true);
  const [segment, setSegment] = useState('overall');

  return (
    <PatternSection id="forms">
      <PatternEntry id="text-fields" guidance="Validate on submit, show the error under the field and move focus to the first one.">
        <BezelCard>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Website address" placeholder="example.com" fullWidth data-testid="textfield-standard" />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Email" type="email" helperText="We send scan alerts here." fullWidth data-testid="textfield-helper" />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Site name"
                error
                helperText="Enter a name for this site."
                fullWidth
                data-testid="textfield-error"
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Plan" value="Free" disabled fullWidth data-testid="textfield-disabled" />
            </Grid>
          </Grid>
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="selection-controls">
        <BezelCard>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Stack gap={2}>
                <FormControl fullWidth>
                  <InputLabel id="pattern-frequency-label">Scan frequency</InputLabel>
                  <Select
                    labelId="pattern-frequency-label"
                    value={frequency}
                    label="Scan frequency"
                    onChange={(event) => setFrequency(event.target.value)}
                    data-testid="select-standard"
                  >
                    <MenuItem value="weekly">Weekly</MenuItem>
                    <MenuItem value="paused">Paused</MenuItem>
                  </Select>
                </FormControl>
                <FormControlLabel
                  control={<Checkbox checked={digest} onChange={(event) => setDigest(event.target.checked)} data-testid="checkbox-standard" />}
                  label="Include fixed issues in the digest"
                />
                <FormControlLabel
                  control={<Switch checked={alerts} onChange={(event) => setAlerts(event.target.checked)} data-testid="switch-standard" />}
                  label="Email me when a scan finds new issues"
                />
              </Stack>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <FormControl>
                <FormLabel id="pattern-billing-label">Billing</FormLabel>
                <RadioGroup aria-labelledby="pattern-billing-label" value={plan} onChange={(event) => setPlan(event.target.value)}>
                  <FormControlLabel value="monthly" control={<Radio data-testid="radio-option1" />} label="Monthly" />
                  <FormControlLabel value="yearly" control={<Radio data-testid="radio-option2" />} label="Yearly" />
                </RadioGroup>
              </FormControl>
            </Grid>
          </Grid>
        </BezelCard>
      </PatternEntry>

      <PatternEntry id="segmented-toggle" guidance="The selected segment is outlined by a ring, not a shadow.">
        <BezelCard>
          <SegmentedToggleGroup
            exclusive
            size="small"
            value={segment}
            onChange={(_, next: string | null) => next && setSegment(next)}
            aria-label="Dataset"
            data-testid="toggle-group"
          >
            <ToggleButton value="overall">
              <Icon name="analytics" style={{ fontSize: 16 }} aria-hidden />
              Overall
            </ToggleButton>
            <ToggleButton value="desktop">
              <Icon name="computer" style={{ fontSize: 16 }} aria-hidden />
              Desktop
            </ToggleButton>
            <ToggleButton value="mobile">
              <Icon name="smartphone" style={{ fontSize: 16 }} aria-hidden />
              Mobile
            </ToggleButton>
          </SegmentedToggleGroup>
        </BezelCard>
      </PatternEntry>
    </PatternSection>
  );
}

export default FormsSection;
