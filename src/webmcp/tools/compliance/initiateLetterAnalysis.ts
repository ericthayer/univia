import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useWebMCP } from 'use-webmcp-tool';
import { ROUTE_PATHS } from '../../../config/navigation';
import { useAuth } from '../../../contexts/AuthContext';
import { defineTool } from '../../lib/budgets';
import { toolError } from '../../lib/errors';

export const initiateLetterAnalysisTool = defineTool({
  name: 'initiate_letter_analysis',
  description:
    'Opens the demand letter page so the user can upload an accessibility demand letter for AI analysis. Use it when the user wants a letter checked. The user chooses the file and presses Analyze; the tool never uploads anything.',
  inputSchema: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
});

const READY_TIMEOUT_MS = 5000;
const POLL_MS = 50;
/** Signals rendered by `DemandLetters` once the page has loaded. */
const READY_SELECTOR = '#letters-title, [aria-label="Upload a demand letter"]';

export const LETTERS_READY_MESSAGE =
  'The demand letter upload page is open. Ask the user to choose their PDF or image and press Analyze. The file is sent to Google Gemini only when they submit.';

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(toolError('Cancelled.'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(toolError('Cancelled.'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function waitForLettersPage(signal: AbortSignal, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (document.querySelector(READY_SELECTOR)) return;
    if (Date.now() >= deadline) {
      throw toolError(
        'The demand letter page did not finish loading. Ask the user to open Analyze Demand Letters from the menu.',
      );
    }
    await sleep(POLL_MS, signal);
  }
}

/**
 * Registers `initiate_letter_analysis`. A hand-off only: it navigates to
 * `/letters` and the user picks and submits the file, so no document ever
 * reaches Gemini from the tool. Enabled with the same rule as the route's
 * `ProtectedRoute` guard (auth resolved and any session, including anonymous).
 */
export function useInitiateLetterAnalysisTool(timeoutMs: number = READY_TIMEOUT_MS): void {
  const navigate = useNavigate();
  const location = useLocation();
  const pathRef = useRef(location.pathname);
  pathRef.current = location.pathname;
  const { user, loading } = useAuth();

  useWebMCP<Record<string, never>, object>({
    ...initiateLetterAnalysisTool,
    enabled: !loading && !!user,
    execute: async (_args, { signal }) => {
      if (pathRef.current !== ROUTE_PATHS.LETTERS) {
        navigate(ROUTE_PATHS.LETTERS);
      }
      await waitForLettersPage(signal, timeoutMs);
      return { status: 'requires_user_action', message: LETTERS_READY_MESSAGE };
    },
  });
}
