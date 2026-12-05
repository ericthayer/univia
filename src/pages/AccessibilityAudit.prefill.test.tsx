import { screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../test/renderWithTheme';

const requestLighthouseAudit = vi.fn();

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, isRegistered: false, isAnonymous: false }),
}));

vi.mock('../services/supabaseClient', () => {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'order', 'eq', 'limit']) chain[m] = () => chain;
  chain.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
  return { supabase: { from: () => chain } };
});

vi.mock('../services/session', () => ({
  ensureSession: vi.fn(),
}));

vi.mock('../services/lighthouseAudit.service', () => ({
  requestLighthouseAudit: (...args: unknown[]) => requestLighthouseAudit(...args),
  hasFailedDevice: () => false,
  LighthouseAuditError: class extends Error {},
}));

import AccessibilityAudit from './AccessibilityAudit';

let lastSearch = '';
function LocationProbe() {
  lastSearch = useLocation().search;
  return null;
}

function renderAt(path: string) {
  return renderWithTheme(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/audit"
          element={
            <>
              <AccessibilityAudit />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('AccessibilityAudit ?url= prefill', () => {
  beforeEach(() => {
    requestLighthouseAudit.mockReset();
    lastSearch = '';
  });

  it('fills the address, focuses Run Audit, and does not start a run', async () => {
    renderAt('/audit?url=https%3A%2F%2Facme.com%2F');

    const input = screen.getByLabelText(/website address/i);
    await waitFor(() => expect(input).toHaveValue('https://acme.com/'));
    const run = screen.getByRole('button', { name: /run audit/i });
    await waitFor(() => expect(run).toHaveFocus());
    expect(requestLighthouseAudit).not.toHaveBeenCalled();
  });

  it('removes the url param after prefilling and keeps other params', async () => {
    renderAt('/audit?tab=metrics&url=acme.com');

    await waitFor(() => expect(screen.getByLabelText(/website address/i)).toHaveValue('acme.com'));
    await waitFor(() => expect(lastSearch).toBe('?tab=metrics'));
    expect(requestLighthouseAudit).not.toHaveBeenCalled();
  });

  it('leaves the field empty without the param', () => {
    renderAt('/audit');
    expect(screen.getByLabelText(/website address/i)).toHaveValue('');
  });
});
