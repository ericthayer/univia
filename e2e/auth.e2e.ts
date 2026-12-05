import { test, expect, openNavigation, signIn } from './support/test';
import { USER_EMAIL } from './support/fixtures';

test.describe('sign in', () => {
  test('email and password sign in lands on the dashboard', async ({ page, supabase }) => {
    await signIn(page);

    await expect(page.getByRole('heading', { level: 1, name: 'Your Audit Performance' })).toBeVisible();
    const tokenCall = supabase.callsTo('/auth/v1/token').at(-1);
    expect(tokenCall?.body?.email).toBe(USER_EMAIL);
    // The signed-out Sign In entry is gone once the account loads.
    const nav = await openNavigation(page);
    await expect(nav.getByRole('button', { name: /dashboard/i }).first()).toBeVisible();
    await expect(nav.getByRole('button', { name: /sign in/i })).toHaveCount(0);
  });

  test('a wrong password shows an error and stays on sign in', async ({ page }) => {
    await page.goto('/signin');
    await page.getByRole('textbox', { name: 'Email address' }).fill(USER_EMAIL);
    await page.getByRole('textbox', { name: 'Password' }).fill('wrong-password');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();

    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/signin/);
  });
});
