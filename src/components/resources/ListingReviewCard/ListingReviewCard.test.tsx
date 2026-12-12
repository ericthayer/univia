import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';
import type { AdminListing } from '../../../services/directory.service';

const decide = vi.fn<(...args: unknown[]) => Promise<{ ok: true; value: string }>>(() => Promise.resolve({ ok: true as const, value: 'rejected' }));
const suspend = vi.fn<(...args: unknown[]) => Promise<{ ok: true; value: null }>>(() => Promise.resolve({ ok: true as const, value: null }));

vi.mock('../../../services/directory.service', async () => {
  const actual = await vi.importActual<typeof import('../../../services/directory.service')>('../../../services/directory.service');
  return { ...actual, decideListing: (...args: unknown[]) => decide(...args), suspendListing: (...args: unknown[]) => suspend(...args) };
});

import { ListingReviewCard } from './ListingReviewCard';

const base: AdminListing = {
  id: 'l1', owner_user_id: 'u1', account_email: 'audits@example.org', account_name: 'Jane', category: 'accessibility_auditor',
  name: 'Example Audits', organization: null, description: 'Manual WCAG 2.2 audits with screen reader testing and VPAT/ACR reports.',
  website: 'https://audits.example.org', contact_email: null, phone: null, location: null, service_states: [], remote: true,
  services: ['manual_audit'], languages: [], pricing_note: null, pro_bono: false,
  credentials: [
    { kind: 'iaap_cpwa', identifier: 'Jane Example' },
    { kind: 'portfolio', identifier: 'Retail audits', url: 'https://audits.example.org/work' },
  ],
  attestation_version: '2026-12-12', attested_at: '2026-12-12T00:00:00Z', status: 'pending_review',
  submitted_at: '2026-12-12T00:00:00Z', reviewed_at: null, review_note: null, approved_at: null, reconfirm_by: null,
};

describe('ListingReviewCard', () => {
  it('approves with the positions of the credentials the admin ticked', async () => {
    const user = userEvent.setup();
    renderWithTheme(<ListingReviewCard listing={base} onChanged={vi.fn()} />);
    await user.click(screen.getByRole('checkbox', { name: /Portfolio · Retail audits/ }));
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(decide).toHaveBeenCalledWith('l1', 'approve', [1], '', base.credentials);
    expect(screen.getByRole('link', { name: /IAAP website/ })).toHaveAttribute('target', '_blank');
  });

  it('needs a note before asking for changes or rejecting, then asks before rejecting', async () => {
    decide.mockClear();
    const user = userEvent.setup();
    renderWithTheme(<ListingReviewCard listing={base} onChanged={vi.fn()} />);
    const note = screen.getByRole('textbox', { name: /Note to the applicant/ });
    await user.click(screen.getByRole('button', { name: 'Request changes' }));
    expect(decide).not.toHaveBeenCalled();
    expect(note).toHaveFocus();
    expect(note).toHaveAttribute('aria-invalid', 'true');
    expect(note).toHaveAccessibleDescription('Add a note for the applicant.');

    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(note);
    await user.paste('Not a defense practice.');
    expect(note).toHaveAttribute('aria-invalid', 'false');
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Reject Example Audits?' })).getByRole('button', { name: 'Reject' }));
    expect(decide).toHaveBeenCalledWith('l1', 'reject', [], 'Not a defense practice.');
  });

  it('offers only suspension for a live listing, after confirmation', async () => {
    const user = userEvent.setup();
    renderWithTheme(
      <ListingReviewCard
        listing={{ ...base, status: 'approved', credentials: [{ ...base.credentials[0], verified_at: '2026-12-12T00:00:00Z' }] }}
        onChanged={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByText(/IAAP CPWA · Jane Example \(checked/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Suspend listing' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('textbox', { name: /Reason for suspending/ }));
    await user.paste('Reported as a plaintiff firm.');
    await user.click(screen.getByRole('button', { name: 'Suspend listing' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Suspend Example Audits?' })).getByRole('button', { name: 'Suspend' }));
    expect(suspend).toHaveBeenCalledWith('l1', 'Reported as a plaintiff firm.');
  });
});
