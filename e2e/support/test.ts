import { test as base, expect, type Page } from '@playwright/test';
import { SupabaseMock } from './supabaseMock';
import { USER_EMAIL, USER_PASSWORD } from './fixtures';

interface SmokeFixtures {
  supabase: SupabaseMock;
}

function isLocal(url: URL): boolean {
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

/**
 * Every spec gets a fresh mocked backend, no third-party network, and fails on
 * an uncaught page error so a crash on any screen breaks the build.
 */
export const test = base.extend<SmokeFixtures>({
  supabase: async ({ page }, provide, testInfo) => {
    const mock = new SupabaseMock();
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.stack ?? error.message));

    await page.route(
      (url) => !isLocal(url) && !url.href.startsWith('https://test-project.supabase.co/'),
      (route) => route.abort('blockedbyclient'),
    );
    await mock.install(page);

    await provide(mock);

    if (mock.unhandled.length) {
      await testInfo.attach('unmocked-supabase-calls', { body: mock.unhandled.join('\n'), contentType: 'text/plain' });
    }
    expect(pageErrors, 'uncaught errors in the page').toEqual([]);
  },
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
