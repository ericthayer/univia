import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { installCsp } from './csp';
import { SupabaseMock } from './supabaseMock';
import { USER_EMAIL, USER_PASSWORD } from './fixtures';

interface SmokeFixtures {
  supabase: SupabaseMock;
}

function isLocal(url: URL): boolean {
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

/**
 * Every spec gets a fresh mocked backend (auto fixture, even when a test only
 * asks for `page`), no third-party network, and the production
 * Content-Security-Policy-Report-Only header from netlify.toml. It fails on an
 * uncaught page error, an unmocked Supabase call or a CSP violation.
 */
export const test = base.extend<SmokeFixtures>({
  supabase: [async ({ page }, provide, testInfo) => {
    const mock = new SupabaseMock();
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.stack ?? error.message));

    await page.route(
      (url) => !isLocal(url) && !url.href.startsWith('https://test-project.supabase.co/'),
      (route) => route.abort('blockedbyclient'),
    );
    await mock.install(page);
    const cspViolations = await installCsp(page);

    await provide(mock);

    if (mock.unhandled.length) {
      await testInfo.attach('unmocked-supabase-calls', { body: mock.unhandled.join('\n'), contentType: 'text/plain' });
    }
    expect(pageErrors, 'uncaught errors in the page').toEqual([]);
    expect(mock.unhandled, 'Supabase calls with no mock handler (see e2e/README.md)').toEqual([]);
    expect(cspViolations, 'Content-Security-Policy violations (see netlify.toml)').toEqual([]);
  }, { auto: true }],
});

export { expect };

/** Signs in through the real Sign In form against the mocked Auth endpoint. */
export async function signIn(page: Page): Promise<void> {
  await page.goto('/signin');
  await page.getByLabel(/email/i).fill(USER_EMAIL);
  await page.getByLabel(/password/i).first().fill(USER_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page).not.toHaveURL(/\/signin/);
}

/**
 * The site navigation as the viewport shows it: the header nav on desktop, the
 * drawer (opened first) on phones.
 */
export async function openNavigation(page: Page): Promise<Locator> {
  const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
  const headerNav = page.getByRole('banner').getByRole('navigation', { name: 'Main navigation' });
  // Wait for the header to settle on one layout before deciding which one this is.
  await expect(menuButton.or(headerNav)).toBeVisible();
  if (await menuButton.isVisible()) {
    await menuButton.click();
    // The header's aria-controls names #mobile-navigation, which the drawer lacks, so find it by role.
    const drawerNav = page.getByRole('dialog').getByRole('navigation', { name: 'Main navigation' });
    await expect(drawerNav).toBeVisible();
    return drawerNav;
  }
  return headerNav;
}
