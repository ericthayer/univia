import { useNavigate } from 'react-router-dom';
import { useWebMCP } from 'use-webmcp-tool';
import { defineTool } from '../../lib/budgets';
import { toolError } from '../../lib/errors';

export const initiateWebAuditTool = defineTool({
  name: 'initiate_web_audit',
  description:
    "Opens the website audit page with the address filled in, ready for the user to start it. Use when the user wants to check a website's accessibility. It does not run the audit: tell the user to press Run Audit, because each run uses their audit allowance.",
  inputSchema: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'Website address to audit, for example https://example.com or example.com.',
      },
    },
    required: ['url'],
    additionalProperties: false,
  },
});

const PREFILL_TIMEOUT_MS = 5000;
const POLL_MS = 50;
/** The audit page's Website Address field (the only `type="url"` input there). */
const URL_FIELD_SELECTOR = 'input[type="url"][autocomplete="url"]';

/**
 * Normalizes a user-supplied address into the HTTPS URL the audit service
 * accepts. Throws an actionable tool error for anything it cannot audit.
 */
export function normalizeAuditUrl(input: unknown): string {
  const raw = typeof input === 'string' ? input.trim() : '';
  if (!raw) throw toolError('Give the website address to audit, for example example.com.');

  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(raw);
  const hasScheme = schemeMatch !== null && (raw.includes('://') || !/^\d+$/.test(raw.slice(schemeMatch[0].length).split('/')[0]));
  if (hasScheme) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      throw toolError('Only http and https website addresses can be audited. Give an address such as https://example.com.');
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(hasScheme ? raw : `https://${raw}`);
  } catch {
    throw toolError("That doesn't look like a website address. Give one such as example.com or https://example.com/page.");
  }
  const host = parsed.hostname;
  if (/\s/.test(raw) || !host || (!host.includes('.') && host !== 'localhost') || host.startsWith('.') || host.endsWith('.')) {
    throw toolError("That doesn't look like a website address. Give one such as example.com or https://example.com/page.");
  }
  parsed.protocol = 'https:';
  return parsed.href;
}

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

async function waitForPrefill(url: string, signal: AbortSignal): Promise<void> {
  const deadline = Date.now() + PREFILL_TIMEOUT_MS;
  for (;;) {
    const field = document.querySelector<HTMLInputElement>(URL_FIELD_SELECTOR);
    if (field?.disabled) {
      throw toolError('The audit page is busy with another run. Ask the user to wait for it to finish, then try again.');
    }
    if (field && field.value === url) return;
    if (Date.now() >= deadline) {
      throw toolError('The audit page did not open with the address filled in. Ask the user to go to the Audit page and enter it.');
    }
    await sleep(POLL_MS, signal);
  }
}

interface InitiateWebAuditArgs {
  url?: string;
}

/** Registers `initiate_web_audit` (public). Hands off to the user; never runs an audit. */
export function useInitiateWebAuditTool(): void {
  const navigate = useNavigate();

  useWebMCP<InitiateWebAuditArgs, object>({
    ...initiateWebAuditTool,
    execute: async ({ url }, { signal }) => {
      const target = normalizeAuditUrl(url);
      navigate(`/audit?url=${encodeURIComponent(target)}`);
      await waitForPrefill(target, signal);
      return { status: 'ready', url: target, message: 'Ready. Ask the user to press Run audit.' };
    },
  });
}
