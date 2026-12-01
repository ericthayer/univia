import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';
import type { AdminApplication } from '../../../services/programs.service';

const decide = vi.fn(() => Promise.resolve({ ok: true, value: 'declined' }));

vi.mock('../../../services/programs.service', async () => {
  const actual = await vi.importActual<typeof import('../../../services/programs.service')>('../../../services/programs.service');
  return { ...actual, decideProgramApplication: (...args: unknown[]) => decide(...(args as [])) };
});

import { ProgramReviewCard } from './ProgramReviewCard';

const app: AdminApplication = {
  id: 'a1', user_id: 'u2', account_email: 'director@helpinghands.org', account_name: 'Dana', track: 'organization',
  org_type: 'nonprofit', org_name: 'Helping Hands', website: 'helpinghands.org', ein: '123456789', applicant_role: 'Director',
  school_email: null, note: null, status: 'pending_review', email_verified_at: null, academic_domain: false,
  domain_matches_website: true, created_at: '2026-11-29T00:00:00Z', decided_at: null, decision_note: null, expires_at: null,
};

describe('ProgramReviewCard', () => {
  it('shows the EIN formatted with the IRS lookup', () => {
    renderWithTheme(<ProgramReviewCard application={app} onChanged={vi.fn()} />);
    expect(screen.getByText('12-3456789')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /irs tax exempt search/i })).toHaveAttribute('href', 'https://apps.irs.gov/app/eos/');
  });

  it('asks before declining, naming the organization', async () => {
    const onChanged = vi.fn();
    const user = userEvent.setup();
    renderWithTheme(<ProgramReviewCard application={app} onChanged={onChanged} />);

    await user.click(screen.getByRole('button', { name: 'Decline' }));
    expect(decide).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Decline Helping Hands?' });
    await user.click(within(dialog).getByRole('button', { name: 'Decline' }));

    expect(decide).toHaveBeenCalledWith('a1', false, '');
    expect(onChanged).toHaveBeenCalled();
  });
});
