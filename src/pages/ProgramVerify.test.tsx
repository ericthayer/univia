import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../test/renderWithTheme';

const confirm = vi.fn();

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isRegistered: false, refreshProfile: vi.fn() }),
}));

vi.mock('../services/programs.service', async () => {
  const actual = await vi.importActual<typeof import('../services/programs.service')>('../services/programs.service');
  return { ...actual, confirmProgramEmail: (...args: unknown[]) => confirm(...args) };
});

import ProgramVerify from './ProgramVerify';

const TOKEN = 'c'.repeat(64);

function renderPage(search: string) {
  return renderWithTheme(
    <MemoryRouter initialEntries={[`/programs/verify${search}`]}>
      <ProgramVerify />
    </MemoryRouter>,
  );
}

describe('ProgramVerify', () => {
  it('waits for a click before using the token', async () => {
    confirm.mockResolvedValue({ ok: true, value: 'approved' });
    const user = userEvent.setup();
    renderPage(`?token=${TOKEN}`);

    expect(confirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /confirm school email/i }));

    expect(confirm).toHaveBeenCalledWith(TOKEN);
    expect(await screen.findByRole('heading', { name: 'Your Education plan is active' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Monitor' })).toHaveAttribute('href', '/monitor');
  });

  it('explains a malformed link without calling the server', () => {
    renderPage('?token=nope');
    expect(screen.getByRole('heading', { name: 'This link is not valid' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /confirm/i })).not.toBeInTheDocument();
  });

  it('sends non-school domains to review', async () => {
    confirm.mockResolvedValue({ ok: true, value: 'pending_review' });
    const user = userEvent.setup();
    renderPage(`?token=${TOKEN}`);
    await user.click(screen.getByRole('button', { name: /confirm school email/i }));
    expect(await screen.findByText(/a person will review it/i)).toBeInTheDocument();
  });
});
