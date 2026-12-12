import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';
import type { ListingSubmission } from '../../../services/directory.service';

const submit = vi.fn<(listing: ListingSubmission) => Promise<{ ok: true; value: 'pending_review' }>>(() => Promise.resolve({ ok: true as const, value: 'pending_review' as const }));

vi.mock('../../../services/directory.service', async () => {
  const actual = await vi.importActual<typeof import('../../../services/directory.service')>('../../../services/directory.service');
  return { ...actual, submitListing: (listing: ListingSubmission) => submit(listing) };
});

import { ListingApplicationForm } from './ListingApplicationForm';
import { emptyDraft } from '../listingForm';

describe('ListingApplicationForm', () => {
  it('focuses the first problem instead of submitting an incomplete application', async () => {
    const user = userEvent.setup();
    renderWithTheme(<ListingApplicationForm initial={emptyDraft()} onSubmitted={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /Submit for review/ }));
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: /Name or firm/ })).toHaveFocus();
    expect(screen.getByText('Accept each of the listing terms.')).toBeInTheDocument();
  });

  it('submits an attorney application with the plaintiff-work term', async () => {
    const onSubmitted = vi.fn();
    const user = userEvent.setup();
    renderWithTheme(<ListingApplicationForm initial={emptyDraft()} onSubmitted={onSubmitted} />);

    // Paste rather than type: keystroke-by-keystroke entry of the long fields exceeds the 5s test budget on CI.
    const fill = async (name: RegExp | string, value: string) => {
      await user.click(screen.getByRole('textbox', { name }));
      await user.paste(value);
    };
    await fill(/Name or firm/, 'Example Counsel');
    await fill(/^Website/, 'counsel.example.org');
    await fill(/What you help with/, 'Defends small businesses against ADA Title III demand letters and website suits.');
    await fill(/States you serve/, 'CA');
    await user.click(screen.getByRole('checkbox', { name: 'Demand letter defense' }));
    await fill('Bar number', '123456');
    await user.click(screen.getByRole('combobox', { name: 'State of admission' }));
    await user.click(await screen.findByRole('option', { name: 'California' }));
    for (const term of screen.getAllByRole('group', { name: 'Listing terms' })[0].querySelectorAll('input[type="checkbox"]')) {
      await user.click(term);
    }
    expect(screen.getByRole('checkbox', { name: /do not file ADA Title III/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: /Submit for review/ }));

    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0][0]).toMatchObject({
      category: 'ada_attorney',
      website: 'https://counsel.example.org',
      service_states: ['CA'],
      credentials: [{ kind: 'bar', identifier: '123456', jurisdiction: 'CA' }],
    });
    expect(onSubmitted).toHaveBeenCalledWith('pending_review');
  });
});
