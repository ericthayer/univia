import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../test/renderWithTheme';
import type { ProgramStatus } from '../services/programs.service';

let mockIsRegistered = true;
let mockStatus: ProgramStatus = { membership: null, application: null, last_closed: null };
const startEducator = vi.fn();
const withdraw = vi.fn();

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    isRegistered: mockIsRegistered,
    loading: false,
    profile: mockIsRegistered ? { id: 'user-1', email: 'me@example.org', tier: 'basic' } : null,
    refreshProfile: vi.fn(() => Promise.resolve()),
  }),
}));

vi.mock('../services/programs.service', async () => {
  const actual = await vi.importActual<typeof import('../services/programs.service')>('../services/programs.service');
  return {
    ...actual,
    getProgramStatus: vi.fn(() => Promise.resolve({ ok: true, value: mockStatus })),
    startEducatorApplication: (...args: unknown[]) => startEducator(...args),
    withdrawProgramApplication: (...args: unknown[]) => withdraw(...args),
  };
});

import Programs from './Programs';

function renderPage(entry = '/programs') {
  return renderWithTheme(
    <MemoryRouter initialEntries={[entry]}>
      <Programs />
    </MemoryRouter>,
  );
}

describe('Programs', () => {
  afterEach(() => {
    mockIsRegistered = true;
    mockStatus = { membership: null, application: null, last_closed: null };
    startEducator.mockReset();
    withdraw.mockReset();
  });

  it('flags a malformed optional website inline instead of sending it', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByRole('textbox', { name: /school email/i }), 'me@state.edu');
    await user.type(screen.getByRole('textbox', { name: /school name/i }), 'State');
    await user.type(screen.getByRole('textbox', { name: /school website/i }), 'not-a-website');
    await user.type(screen.getByRole('textbox', { name: /your role/i }), 'Teacher');
    await user.click(screen.getByRole('button', { name: /send confirmation email/i }));

    expect(startEducator).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: /school website/i })).toHaveFocus();
    expect(screen.getByText(/like school\.org/i)).toBeInTheDocument();
  });

  it('asks signed-out visitors to create an account before applying', async () => {
    mockIsRegistered = false;
    renderPage();

    const card = await screen.findByRole('region', { name: 'Sign in to apply' });
    expect(within(card).getByRole('link', { name: /create a free account/i })).toHaveAttribute('href', '/signup');
    expect(screen.queryByRole('textbox', { name: /school email/i })).not.toBeInTheDocument();
  });

  it('opens the form for the track in the link', async () => {
    renderPage('/programs?track=organization');

    expect(await screen.findByRole('textbox', { name: /organization name/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nonprofit & School' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('asks for the school website when the email is not a school domain, and focuses the first error', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByRole('textbox', { name: /school email/i }), 'pat@district.org');
    expect(screen.getByText(/not a school domain we recognize/i)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /school name/i }), 'Lincoln');
    await user.type(screen.getByRole('textbox', { name: /your role/i }), 'Teacher');
    await user.click(screen.getByRole('button', { name: /send confirmation email/i }));

    expect(startEducator).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: /school website/i })).toHaveFocus();
  });

  it('sends the confirmation email for a school address', async () => {
    startEducator.mockResolvedValue({ ok: true, value: 'awaiting_email' });
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByRole('textbox', { name: /school email/i }), 'me@state.edu');
    await user.type(screen.getByRole('textbox', { name: /school name/i }), 'State University');
    await user.type(screen.getByRole('textbox', { name: /your role/i }), 'Student');
    await user.click(screen.getByRole('button', { name: /send confirmation email/i }));

    expect(startEducator).toHaveBeenCalledWith({ schoolEmail: 'me@state.edu', schoolName: 'State University', schoolWebsite: '', role: 'Student' });
    expect(await screen.findByText(/confirmation email sent/i)).toBeInTheDocument();
  });

  it('shows an application in review without a form', async () => {
    mockStatus = {
      membership: null,
      last_closed: null,
      application: {
        track: 'organization', org_type: 'nonprofit', org_name: 'Helping Hands', status: 'pending_review',
        school_email: null, created_at: '2026-11-29T12:00:00Z',
      },
    };
    renderPage();

    expect(await screen.findByRole('heading', { name: /nonprofit & school application for helping hands/i })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Apply' })).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /withdraw application/i }));
    const dialog = screen.getByRole('dialog', { name: 'Withdraw your application?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(withdraw).not.toHaveBeenCalled();
  });

  it('shows an active plan and opens renewal only in the last 30 days', async () => {
    mockStatus = {
      application: null,
      last_closed: null,
      membership: {
        track: 'educator', org_name: 'State University', approved_at: '2026-11-01T00:00:00Z',
        expires_at: '2027-11-01T00:00:00Z', site_limit: 1, renewal_open: false,
      },
    };
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Your Education plan is active' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Monitor' })).toHaveAttribute('href', '/monitor');
    expect(screen.queryByRole('region', { name: /renew your plan|apply/i })).not.toBeInTheDocument();
  });
});
