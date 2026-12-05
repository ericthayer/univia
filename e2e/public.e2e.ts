import { test, expect } from './support/test';

test.describe('signed out', () => {
  test('home loads with a guest session and the primary tools', async ({ page, supabase }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: /accessibility checkup/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run a Web Accessibility Audit' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Analyze ADA Violation Demand Letters' })).toBeVisible();
    // Public tools run on an invisible guest session.
    await expect.poll(() => supabase.callsTo('/auth/v1/signup').length).toBeGreaterThan(0);
  });

  test('pricing page renders the plans', async ({ page }) => {
    await page.goto('/pricing');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('$9', { exact: false }).first()).toBeVisible();
  });

  test('sign in page renders every way to sign in', async ({ page }) => {
    await page.goto('/signin');

    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in with GitHub' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Email address' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible();
  });

  test('unknown routes show the not found page', async ({ page }) => {
    await page.goto('/this-page-does-not-exist');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('main')).toContainText(/not found|404/i);
  });
});
