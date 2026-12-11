import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { SUPABASE_ORIGIN } from './fixtures';

/**
 * Serves the Content-Security-Policy-Report-Only header from netlify.toml in the
 * E2E suite (vite preview does not read netlify.toml) and records every
 * violation, so a change that would break the policy fails the smoke tests
 * before Sentry ever sees a report.
 */

const PROD_SUPABASE_ORIGIN = 'https://idbjyjduwsmecsuxsggj.supabase.co';
const PROD_SUPABASE_WS = 'wss://idbjyjduwsmecsuxsggj.supabase.co';
const NETLIFY_TOML = fileURLToPath(new URL('../../netlify.toml', import.meta.url));

/** The policy as Netlify serves it. Kept on one line in netlify.toml. */
export function readNetlifyCsp(): string {
  const match = /^\s*Content-Security-Policy-Report-Only\s*=\s*"([^"]+)"\s*$/m.exec(readFileSync(NETLIFY_TOML, 'utf8'));
  if (!match) throw new Error('netlify.toml has no one-line Content-Security-Policy-Report-Only header');
  return match[1];
}

/**
 * The production policy pointed at the mocked Supabase project, without the
 * report endpoints (the suite never talks to Sentry).
 */
export function e2eCsp(policy: string = readNetlifyCsp()): string {
  const testWs = SUPABASE_ORIGIN.replace(/^https:/, 'wss:');
  return policy
    .split(';')
    .map((directive) => directive.trim())
    .filter((directive) => directive && !/^report-(uri|to)\b/.test(directive))
    .map((directive) => directive.replaceAll(PROD_SUPABASE_ORIGIN, SUPABASE_ORIGIN).replaceAll(PROD_SUPABASE_WS, testWs))
    .join('; ');
}

const CONSOLE_VIOLATION = /Content Security Policy/i;

/**
 * Adds the report-only header to every HTML document the preview server
 * returns and collects violations from the `securitypolicyviolation` event and
 * the console. Returns the live list.
 */
export async function installCsp(page: Page): Promise<string[]> {
  const policy = e2eCsp();
  const violations: string[] = [];

  await page.exposeBinding('__univiaCspViolation', (_source, summary: string) => {
    violations.push(summary);
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const report = (window as unknown as { __univiaCspViolation?: (summary: string) => void }).__univiaCspViolation;
      report?.(`${event.effectiveDirective} blocked ${event.blockedURI || '(inline)'} at ${event.sourceFile}:${event.lineNumber}`);
    });
  });
  page.on('console', (message) => {
    if (CONSOLE_VIOLATION.test(message.text())) violations.push(`console: ${message.text()}`);
  });

  await page.route(
    (url) => url.hostname === 'localhost' || url.hostname === '127.0.0.1',
    async (route) => {
      if (route.request().resourceType() !== 'document') return route.fallback();
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'content-security-policy-report-only': policy },
      });
    },
  );

  return violations;
}
