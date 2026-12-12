import { test, expect, signIn } from './support/test';

test.describe('account settings', () => {
  test('a free-program member sees the plan name, end date and renewal date', async ({ page, supabase }) => {
    supabase.onRpc('my_program_status', () => ({
      membership: {
        track: 'organization',
        org_name: 'Riverside Library',
        approved_at: '2026-11-29T12:00:00Z',
        expires_at: '2027-11-29T12:00:00Z',
        site_limit: 3,
        renewal_open: false,
      },
      application: null,
      last_closed: null,
    }));
    await signIn(page);
    await page.goto('/settings');

    const plan = page.getByRole('region', { name: 'Current Plan' });
    await expect(plan.getByText('Nonprofit & School plan')).toBeVisible();
    // A member without a paid subscription pays nothing, whatever the tier shows.
    await expect(plan.getByText('$0', { exact: true })).toBeVisible();
    await expect(plan.getByText('Free until November 29, 2027.')).toBeVisible();
    await expect(plan.getByText('Renewal opens on October 30, 2027.')).toBeVisible();
  });
});
