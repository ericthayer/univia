import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../test/renderWithTheme';
import type { CampaignStatus, ProgramStatus } from '../services/programs.service';

let mockIsRegistered = true;
let mockStatus: ProgramStatus = { membership: null, application: null, last_closed: null };
let mockCampaign: CampaignStatus | null = {
  label: 'Advent 2026',
  open: true,
  starts_at: '2026-11-30T07:00:00Z',
  ends_at: '2027-02-01T06:59:59Z',
  remaining: 500,
};
const redeem = vi.fn();

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    isRegistered: mockIsRegistered,
    loading: false,
    refreshProfile: vi.fn(() => Promise.resolve()),
  }),
}));

vi.mock('../services/programs.service', async () => {
  const actual = await vi.importActual<typeof import('../services/programs.service')>('../services/programs.service');
  return {
    ...actual,
    getProgramStatus: vi.fn(() => Promise.resolve({ ok: true, value: mockStatus })),
    getCampaignStatus: vi.fn(() => Promise.resolve({ ok: true, value: mockCampaign })),
    redeemProgramCode: (...args: unknown[]) => redeem(...args),
  };
});

import AdventClaim from './AdventClaim';

function renderPage(entry = '/advent?code=BABEL-ASCENT-24') {
  return renderWithTheme(
    <MemoryRouter initialEntries={[entry]}>
      <AdventClaim />
    </MemoryRouter>,
  );
}

describe('AdventClaim', () => {
  afterEach(() => {
    mockIsRegistered = true;
    mockStatus = { membership: null, application: null, last_closed: null };
    mockCampaign = { label: 'Advent 2026', open: true, starts_at: '2026-11-30T07:00:00Z', ends_at: '2027-02-01T06:59:59Z', remaining: 500 };
    redeem.mockReset();
    localStorage.clear();
  });

  it('asks signed-out visitors for an account and remembers the claim link', async () => {
    mockIsRegistered = false;
    renderPage();
    const create = await screen.findByRole('link', { name: /create a free account/i });
    await userEvent.click(create);
    expect(JSON.parse(localStorage.getItem('univia.returnTo') ?? '{}').path).toBe('/advent?code=BABEL-ASCENT-24');
  });

  it('prefills the code and confirms a claim', async () => {
    redeem.mockResolvedValue({ ok: true, value: '2027-11-30T20:00:00Z' });
    renderPage();
    const field = await screen.findByRole('textbox', { name: /prize code/i });
    expect(field).toHaveValue('BABEL-ASCENT-24');
    await userEvent.click(screen.getByRole('button', { name: /claim my free year/i }));
    expect(redeem).toHaveBeenCalledWith('advent-2026', 'BABEL-ASCENT-24');
    expect(await screen.findByRole('heading', { name: /your free year is claimed/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /add your site in monitor/i })).toBeInTheDocument();
  });

  it('shows the server reason when a claim is refused', async () => {
    redeem.mockResolvedValue({ ok: false, message: 'This account has already claimed its free year.' });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /claim my free year/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/already claimed/i);
  });

  it('shows an active claim instead of the form', async () => {
    mockStatus = {
      membership: { track: 'advent', org_name: 'Advent 2026', approved_at: '2026-12-24T00:00:00Z', expires_at: '2027-12-24T00:00:00Z', site_limit: 1, renewal_open: false },
      application: null,
      last_closed: null,
    };
    renderPage();
    expect(await screen.findByRole('heading', { name: /your free year is active/i })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /prize code/i })).not.toBeInTheDocument();
  });

  it('says so when every year is claimed', async () => {
    mockCampaign = { ...mockCampaign!, remaining: 0 };
    renderPage();
    expect(await screen.findByRole('heading', { name: /all free years are claimed/i })).toBeInTheDocument();
  });
});
