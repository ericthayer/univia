import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessibilityAudit } from '../../../types';
import { renderWithTheme } from '../../../test/renderWithTheme';
import { groupAuditsBySession } from '../../../utils/auditSessions';

const deleteIn = vi.fn();

vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));

vi.mock('../../../services/supabaseClient', () => ({
  supabase: {
    from: () => ({
      delete: () => ({
        eq: () => ({
          in: (column: string, ids: string[]) => {
            deleteIn(column, ids);
            return Promise.resolve({ error: null });
          },
        }),
      }),
    }),
  },
}));

import { RecentAuditsList } from './RecentAuditsList';

const audit = (
  id: string,
  session: string | undefined,
  device: 'mobile' | 'desktop',
  url: string,
  createdAt: string
): AccessibilityAudit => ({
  id,
  business_id: 'b1',
  url_scanned: url,
  device_type: device,
  audit_session_id: session,
  created_at: createdAt,
  accessibility_score: 90,
});

// Newest first, as the dashboard query returns them.
const rows = [
  audit('new-m', 's-new', 'mobile', 'https://newer.example', '2026-12-10T10:00:00Z'),
  audit('new-d', 's-new', 'desktop', 'https://newer.example', '2026-12-10T10:00:00Z'),
  audit('old-m', 's-old', 'mobile', 'https://older.example', '2026-12-01T10:00:00Z'),
  audit('old-d', 's-old', 'desktop', 'https://older.example', '2026-12-01T10:00:00Z'),
  audit('legacy', undefined, 'mobile', 'https://legacy.example', '2026-11-01T10:00:00Z'),
];

function renderList(pinnedIds: string[], onPinToggle = vi.fn()) {
  renderWithTheme(
    <MemoryRouter>
      <RecentAuditsList audits={groupAuditsBySession(rows)} pinnedIds={new Set(pinnedIds)} onPinToggle={onPinToggle} />
    </MemoryRouter>
  );
  return onPinToggle;
}

const listedUrls = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => item.textContent ?? '');

describe('RecentAuditsList pins', () => {
  beforeEach(() => deleteIn.mockClear());

  it('shows a run pinned only on its mobile row as pinned and sorts it first', () => {
    renderList(['old-m']);
    const items = listedUrls();
    expect(items[0]).toContain('older.example');
    expect(items[0]).toContain('Pinned');
    expect(screen.getByRole('button', { name: 'Unpin https://older.example' })).toBeInTheDocument();
  });

  it('unpinning a run clears the pins on all of its device rows', async () => {
    const onPinToggle = renderList(['old-m', 'old-d']);
    await userEvent.click(screen.getByRole('button', { name: 'Unpin https://older.example' }));
    await waitFor(() => expect(onPinToggle).toHaveBeenCalled());
    expect(deleteIn).toHaveBeenCalledWith('audit_id', ['old-m', 'old-d']);
  });

  it('keeps legacy rows with no session id pinned by their own id', async () => {
    renderList(['legacy']);
    expect(listedUrls()[0]).toContain('legacy.example');
    await userEvent.click(screen.getByRole('button', { name: 'Unpin https://legacy.example' }));
    await waitFor(() => expect(deleteIn).toHaveBeenCalledWith('audit_id', ['legacy']));
  });
});
