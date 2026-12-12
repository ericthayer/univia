import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../test/renderWithTheme';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    profile: { is_admin: true },
  }),
}));

const USERS = vi.hoisted(() => [
  {
    id: 'u1',
    email: 'ada@example.com',
    full_name: 'Ada Lovelace',
    tier: 'pro',
    status: 'active',
    last_login: '2026-01-17T00:00:00.000Z',
    audit_count: 4,
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'u2',
    email: 'grace@example.com',
    full_name: 'Grace Hopper',
    tier: 'basic',
    status: 'churned',
    last_login: '2025-12-01T00:00:00.000Z',
    audit_count: 0,
    created_at: '2025-11-01T00:00:00.000Z',
  },
]);

vi.mock('../../services/supabaseClient', () => {
  const listQuery = {
    order: vi.fn().mockResolvedValue({ data: USERS, error: null }),
  };
  const countQuery = {
    gte: vi.fn().mockResolvedValue({ count: 1 }),
    eq: vi.fn().mockResolvedValue({ count: 1 }),
  };
  return {
    supabase: {
      rpc: vi.fn().mockResolvedValue({ data: [{ segment: 'browser', guests: 4, active: 1 }], error: null }),
      from: vi.fn(() => ({
        select: vi.fn((_columns?: string, options?: { head?: boolean }) =>
          options?.head ? countQuery : listQuery
        ),
      })),
    },
  };
});

const downloadCsv = vi.hoisted(() => vi.fn());
vi.mock('../../utils/csv', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/csv')>()),
  downloadCsv,
}));

import UserManagement from './UserManagement';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function renderPage(initialEntry = '/admin/users') {
  return renderWithTheme(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/admin/users"
          element={
            <>
              <UserManagement />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('UserManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders real metrics without fabricated revenue or deltas', async () => {
    renderPage();

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('New Users')).toBeInTheDocument();
    expect(screen.getByText('Active Users')).toBeInTheDocument();
    expect(screen.getByText('Churned Users')).toBeInTheDocument();
    expect(screen.queryByText(/revenue/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\+\d+%/)).not.toBeInTheDocument();
  });

  it('writes the status filter to the URL and filters the directory', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /status/i }));
    await user.click(await screen.findByRole('option', { name: 'Churned' }));

    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('status=churned');
    });
    expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument();
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
  });

  it('reads filters from the URL on load and can clear them', async () => {
    const user = userEvent.setup();
    renderPage('/admin/users?tier=enterprise');

    expect(await screen.findByText('No users match these filters')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByTestId('search')).toHaveTextContent('');
  });

  it('offers only Export in the bulk bar and downloads the selected rows as CSV', async () => {
    const user = userEvent.setup();
    renderPage('/admin/users?view=table');

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit user|delete user/i })).not.toBeInTheDocument();

    const rowCheckboxes = screen.getAllByRole('checkbox', { name: 'Select row' });
    await user.click(rowCheckboxes[1]);

    const bar = await screen.findByRole('toolbar', { name: 'Bulk actions' });
    expect(within(bar).getByText('1 selected')).toBeInTheDocument();
    expect(within(bar).getAllByRole('button').map((button) => button.textContent)).toEqual(['Export']);

    await user.click(within(bar).getByRole('button', { name: 'Export selected users as CSV' }));

    expect(downloadCsv).toHaveBeenCalledTimes(1);
    const [fileName, csv] = downloadCsv.mock.calls[0] as [string, string];
    expect(fileName).toMatch(/^univia-users-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(csv.split('\r\n')).toEqual([
      'Name,Email,Plan,Status,Audits,Last active,Joined',
      'Grace Hopper,grace@example.com,Free,churned,0,2025-12-01T00:00:00.000Z,2025-11-01T00:00:00.000Z',
    ]);
  });
});
