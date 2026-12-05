import { test, expect, signIn } from './support/test';
import { SITE_ID, monitorRows } from './support/fixtures';

test.describe('Monitor', () => {
  test('shows the latest scan and open issues, and requests a new scan', async ({ page, supabase }) => {
    supabase
      .seed(monitorRows())
      .onRpc('my_monitor_access', () => true)
      .onRpc('request_site_scan', () => '22000000-0000-4000-8000-000000000002');

    await signIn(page);
    await page.goto('/monitor');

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
    await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: /monitor/i })).toHaveCount(0);

    await page.goto('/monitor');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Scan now' })).toHaveCount(0);
    expect(supabase.callsTo('/rest/v1/sites')).toEqual([]);
  });
});
