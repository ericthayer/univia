import { test, expect, signIn } from './support/test';
import { USER_EMAIL, USER_PASSWORD } from './support/fixtures';

const RETURN_TO_KEY = 'univia.returnTo';
const ANY_TOKEN = 'a'.repeat(43);

test.describe('routing', () => {
  test('an account-only page redirects a guest to sign in', async ({ page }) => {
    await page.goto('/checklist');

    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
  });

  test('signing in from the advent page returns to it with the code', async ({ page, supabase }) => {
    supabase.onRpc('program_campaign_status', () => ({
      label: 'Advent 2026',
      open: true,
      starts_at: '2026-12-01T00:00:00Z',
      ends_at: '2099-01-01T00:00:00Z',
      remaining: 10,
    }));

    await page.goto('/advent?code=SNOW-123');
    await expect(page.getByRole('heading', { level: 1, name: 'Your free year of Univia' })).toBeVisible();
    await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/signin$/);
    await page.getByLabel(/email/i).fill(USER_EMAIL);
    await page.getByLabel(/password/i).first().fill(USER_PASSWORD);
    await page.getByRole('button', { name: /^sign in$/i }).click();

    await expect(page).toHaveURL(/\/advent\?code=SNOW-123$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Your free year of Univia' })).toBeVisible();
  });

  test('the auth callback sends a signed-in person to the stored page', async ({ page }) => {
    await signIn(page);
    await page.evaluate(
      ([key, path]) => localStorage.setItem(key, JSON.stringify({ path, at: Date.now() })),
      [RETURN_TO_KEY, '/pricing'],
    );

    await page.goto('/auth/callback');

    await expect(page).toHaveURL(/\/pricing$/);
  });

  test('the auth callback ignores an off-site return path', async ({ page }) => {
    await signIn(page);
    await page.evaluate(
      ([key, path]) => localStorage.setItem(key, JSON.stringify({ path, at: Date.now() })),
      [RETURN_TO_KEY, '//evil.example/phish'],
    );

    await page.goto('/auth/callback');

    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/$/);
  });

  test('a shared letter link that is unknown shows the unavailable message', async ({ page, supabase }) => {
    supabase.onRpc('get_shared_letter_analysis', () => null);

    await page.goto(`/shared/letter#${ANY_TOKEN}`);

    await expect(page.getByText('This link is not available', { exact: true })).toBeVisible();
    expect(supabase.callsTo('/rest/v1/rpc/get_shared_letter_analysis').length).toBeGreaterThan(0);
  });
});
