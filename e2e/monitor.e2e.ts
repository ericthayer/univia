import { test, expect, openNavigation, signIn } from './support/test';
import { SITE_ID, monitorRows } from './support/fixtures';

test.describe('Monitor', () => {
  test('shows the latest scan and open issues, and requests a new scan', async ({ page, supabase }) => {
    supabase
      .seed(monitorRows())
      .onRpc('my_monitor_access', () => true)
      .onRpc('request_site_scan', () => '22000000-0000-4000-8000-000000000002');

    await signIn(page);
    const nav = await openNavigation(page);
    await nav.getByRole('button', { name: /monitor/i }).click();

    await expect(page).toHaveURL(/\/monitor$/);
    // On phones, let the navigation drawer finish closing so its backdrop can't swallow the clicks below.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Site Monitor' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Latest scan' })).toContainText('1 of 1 pages scanned');
    await expect(
      page.getByRole('table', { name: 'Open issues, most severe first' }).getByRole('rowheader', { name: /sufficient contrast ratio/ }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Scan now' }).click();
    await expect.poll(() => supabase.callsTo('/rest/v1/rpc/request_site_scan').at(-1)?.body).toEqual({ p_site_id: SITE_ID });
  });

  test('an account without Monitor sees no Monitor link and no site data', async ({ page, supabase }) => {
    await signIn(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Your Audit Performance' })).toBeVisible();
    // Wait for the access check so the absence below is a decision, not a loading state.
    await expect.poll(() => supabase.callsTo('/rest/v1/rpc/my_monitor_access').length).toBeGreaterThan(0);
    const nav = await openNavigation(page);
    await expect(nav.getByRole('button', { name: /analyze/i }).first()).toBeVisible();
    await expect(nav.getByRole('button', { name: /monitor/i })).toHaveCount(0);

    await page.goto('/monitor');
    await expect(page.getByText('Monitor is not on for this account yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Scan now' })).toHaveCount(0);
    // No sites to keep, so no site history is loaded.
    expect(supabase.callsTo('/rest/v1/scan_runs')).toEqual([]);
  });

  test('after the plan ends, sites, history and records stay readable without actions', async ({ page, supabase }) => {
    supabase.seed(monitorRows()).onRpc('my_monitor_access', () => false);

    await signIn(page);
    await page.goto('/monitor');
    await expect(page.getByRole('heading', { level: 1, name: 'Site Monitor' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'weekly scans have stopped' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Latest scan' })).toContainText('1 of 1 pages scanned');
    await expect(page.getByRole('region', { name: 'Latest scan' })).toContainText('Weekly scans stopped');
    await expect(
      page.getByRole('table', { name: 'Open issues, most severe first' }).getByRole('rowheader', { name: /sufficient contrast ratio/ }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Scan now' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Mark fixed/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add pages' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add site' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Remediation Record' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Remediation Record' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'new records cannot be made' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create record (PDF)' })).toHaveCount(0);
  });
});
