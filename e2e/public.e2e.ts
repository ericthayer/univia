import { test, expect } from './support/test';
import { AUDIT_SESSION_ID, AUDITED_URL } from './support/fixtures';

test.describe('signed out', () => {
  test('home loads the primary tools without creating a guest user', async ({ page, supabase }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: /accessibility checkup/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run a Web Accessibility Audit' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Analyze ADA Violation Demand Letters' })).toBeVisible();
    // Page views alone never create a guest user (bots and Lighthouse runs load pages too).
    await page.waitForLoadState('networkidle');
    expect(supabase.callsTo('/auth/v1/signup')).toHaveLength(0);
  });

  test('a guest user is created only when the visitor runs an audit', async ({ page, supabase }) => {
    await page.goto('/audit');
    await expect(page.getByRole('heading', { level: 1, name: 'Web Accessibility Audit' })).toBeVisible();
    expect(supabase.callsTo('/auth/v1/signup')).toHaveLength(0);

    await page.getByRole('textbox', { name: 'Website Address' }).fill('example.com');
    await page.getByRole('button', { name: 'Run Audit' }).click();

    await expect(page).toHaveURL(new RegExp(`/audit/${AUDIT_SESSION_ID}$`));
    expect(supabase.callsTo('/auth/v1/signup')).toHaveLength(1);
    expect(supabase.callsTo('/functions/v1/run-lighthouse-audit').at(-1)?.body).toEqual({ url: AUDITED_URL });
  });

  test('resources page reads approved listings through the public directory function', async ({ page, supabase }) => {
    await page.goto('/resources');
    await expect(page.getByRole('heading', { level: 1, name: 'Professional Resources' })).toBeVisible();
    await expect(page.getByText('Vetted listings are on the way')).toBeVisible();
    expect(supabase.callsTo('/rest/v1/rpc/list_professional_listings')).toHaveLength(1);
    expect(supabase.callsTo('/rest/v1/professional_resources')).toHaveLength(0);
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
