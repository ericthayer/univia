import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import { callTool, callToolJson, getTool, installModelContext, parseToolText, uninstallModelContext } from '../../../test/webmcp';
import { checkToolBudget } from '../../lib/budgets';
import { initiateLetterAnalysisTool, LETTERS_READY_MESSAGE, useInitiateLetterAnalysisTool } from './initiateLetterAnalysis';

vi.mock('../../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const mockedUseAuth = vi.mocked(useAuth);

function setAuth(state: 'guest' | 'loading' | 'anonymous' | 'registered') {
  const user = state === 'guest' || state === 'loading' ? null : { id: 'user-1', is_anonymous: state === 'anonymous' };
  mockedUseAuth.mockReturnValue({
    user,
    loading: state === 'loading',
    isAnonymous: state === 'anonymous',
    isRegistered: state === 'registered',
  } as unknown as ReturnType<typeof useAuth>);
}

function Harness({ timeoutMs }: { timeoutMs?: number }) {
  useInitiateLetterAnalysisTool(timeoutMs);
  return null;
}

function PathProbe() {
  const location = useLocation();
  return <div data-testid="path">{location.pathname}</div>;
}

function renderApp(initialPath: string, { lettersReady = true, timeoutMs }: { lettersReady?: boolean; timeoutMs?: number } = {}) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Harness timeoutMs={timeoutMs} />
      <PathProbe />
      <Routes>
        <Route path="/" element={<h1>Dashboard</h1>} />
        <Route path="/letters" element={lettersReady ? <h1 id="letters-title">Demand Letters</h1> : <p>Loading</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  installModelContext();
  setAuth('anonymous');
});

afterEach(() => {
  uninstallModelContext();
  vi.clearAllMocks();
});

describe('initiate_letter_analysis', () => {
  it('fits the tool budgets', () => {
    expect(checkToolBudget(initiateLetterAnalysisTool)).toEqual([]);
  });

  it('is not registered for signed-out visitors', async () => {
    setAuth('guest');
    renderApp('/');
    await new Promise((r) => setTimeout(r, 20));
    expect(getTool('initiate_letter_analysis')).toBeUndefined();
  });

  it('is not registered while auth is loading', async () => {
    setAuth('loading');
    renderApp('/');
    await new Promise((r) => setTimeout(r, 20));
    expect(getTool('initiate_letter_analysis')).toBeUndefined();
  });

  it.each(['anonymous', 'registered'] as const)('is registered for %s sessions, like the /letters route guard', async (state) => {
    setAuth(state);
    renderApp('/');
    await waitFor(() => expect(getTool('initiate_letter_analysis')).toBeDefined());
  });

  it('navigates to /letters and hands off to the user', async () => {
    renderApp('/');
    await waitFor(() => expect(getTool('initiate_letter_analysis')).toBeDefined());

    const result = await callToolJson<{ status: string; message: string }>('initiate_letter_analysis');

    expect(result).toEqual({ status: 'requires_user_action', message: LETTERS_READY_MESSAGE });
    expect(screen.getByTestId('path')).toHaveTextContent('/letters');
    expect(screen.getByRole('heading', { name: 'Demand Letters' })).toBeInTheDocument();
  });

  it('works when the user is already on /letters', async () => {
    renderApp('/letters');
    await waitFor(() => expect(getTool('initiate_letter_analysis')).toBeDefined());

    const result = await callToolJson<{ status: string }>('initiate_letter_analysis');

    expect(result.status).toBe('requires_user_action');
    expect(screen.getByTestId('path')).toHaveTextContent('/letters');
  });

  it('returns an actionable error if the page never loads', async () => {
    renderApp('/', { lettersReady: false, timeoutMs: 120 });
    await waitFor(() => expect(getTool('initiate_letter_analysis')).toBeDefined());

    const response = await callTool('initiate_letter_analysis');

    expect(response.isError).toBe(true);
    expect(parseToolText(response)).toMatch(/Analyze Demand Letters from the menu/);
  });

  it('stops waiting when cancelled', async () => {
    renderApp('/', { lettersReady: false });
    await waitFor(() => expect(getTool('initiate_letter_analysis')).toBeDefined());
    const controller = new AbortController();

    const pending = callTool('initiate_letter_analysis', {}, controller.signal);
    controller.abort();

    // use-webmcp-tool rethrows (rather than wrapping) errors once the call's signal is aborted.
    await expect(pending).rejects.toThrow('Cancelled.');
  });
});
