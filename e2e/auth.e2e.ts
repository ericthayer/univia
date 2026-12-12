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

test.describe('sign up', () => {
  async function fillSignUp(page: import('@playwright/test').Page, email: string) {
    await page.getByRole('textbox', { name: 'Full name' }).fill('New Person');
    await page.getByRole('textbox', { name: 'Email address' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill('a-long-test-password');
    await page.getByRole('button', { name: 'Create Account' }).click();
  }

  test('email sign up asks the visitor to confirm, and can resend the link', async ({ page, supabase }) => {
    await page.goto('/signup');
    await fillSignUp(page, 'new.person@example.com');

    await expect(page.getByRole('status').filter({ hasText: 'Check your inbox' })).toContainText('new.person@example.com');
    await expect(page).toHaveURL(/\/signup/);

    await page.getByRole('button', { name: 'Resend email' }).click();
    await expect(page.getByText('A new link is on its way.')).toBeVisible();
    expect(supabase.callsTo('/auth/v1/resend').at(-1)?.body).toMatchObject({ type: 'signup', email: 'new.person@example.com' });
  });

  test('a guest who signs up again while confirmation is pending gets the inbox step, not an error', async ({ page, supabase }) => {
    // Running an audit makes this visitor a guest.
    await page.goto('/audit');
    await page.getByRole('textbox', { name: 'Website Address' }).fill('example.com');
    await page.getByRole('button', { name: 'Run Audit' }).click();
    await expect(page).toHaveURL(/\/audit\/.+/);

    await page.goto('/signup');
    await fillSignUp(page, 'guest.person@example.com');
    await expect(page.getByRole('status').filter({ hasText: 'Check your inbox' })).toContainText('guest.person@example.com');

    // Submitting the same address again must not call updateUser a second time.
    await page.getByRole('button', { name: 'Use a different email' }).click();
    await fillSignUp(page, 'guest.person@example.com');
    await expect(page.getByRole('status').filter({ hasText: 'Check your inbox' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(supabase.callsTo('/auth/v1/user').filter((call) => call.method === 'PUT')).toHaveLength(1);

    await page.getByRole('button', { name: 'Resend email' }).click();
    await expect(page.getByText('A new link is on its way.')).toBeVisible();
    expect(supabase.callsTo('/auth/v1/resend').at(-1)?.body).toMatchObject({ type: 'email_change', email: 'guest.person@example.com' });
  });
});
