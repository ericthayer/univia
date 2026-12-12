import { test, expect, signIn } from './support/test';
import { STRIPE_CHECKOUT_URL, monitorSubscriptionRow } from './support/fixtures';

test('Monitor Checkout from Pricing returns to a confirmed plan in Account Settings', async ({ page, supabase, baseURL }) => {
  supabase.withProfile({ tier: 'basic', is_admin: true });
  // Stand-in for Stripe: payment "succeeds", the webhook writes the subscription,
  // and Checkout redirects to the success_url billing-session gives it.
  let reachedStripe = false;
  await page.route(`${STRIPE_CHECKOUT_URL}**`, async (route) => {
    reachedStripe = true;
    supabase.seed({ subscriptions: [monitorSubscriptionRow()] });
    await route.fulfill({ status: 303, headers: { location: `${baseURL}/settings?checkout=success` } });
  });

  await signIn(page);
  await page.goto('/pricing');
  const monitorPlan = page.getByRole('article', { name: 'Monitor' });
  await monitorPlan.getByRole('button', { name: 'Upgrade' }).click();

  await expect(page).toHaveURL(/\/settings\?checkout=success$/);
  expect(reachedStripe).toBe(true);
  expect(supabase.callsTo('/functions/v1/billing-session').at(-1)?.body).toEqual({ action: 'checkout', interval: 'year' });
  await expect(page.getByRole('status').filter({ hasText: 'Monitor is on. Thanks for subscribing.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Manage billing' })).toBeVisible();
});

test('Account Settings shows a payment issue while Stripe retries', async ({ page, supabase }) => {
  supabase.withProfile({ tier: 'pro' }).seed({ subscriptions: [{ ...monitorSubscriptionRow(), status: 'past_due' }] });
  await signIn(page);
  await page.goto('/settings');
  await expect(page.getByText(/Monitor stays on while Stripe retries the card/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Manage billing' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View Monitor history' })).toHaveCount(0);
});

test('Account Settings sends an ended plan back to Monitor history and offers resubscribing', async ({ page, supabase }) => {
  supabase
    .withProfile({ tier: 'basic' })
    .seed({ subscriptions: [{ ...monitorSubscriptionRow(), status: 'canceled', ended_at: '2027-01-05T12:00:00.000Z' }] });
  await signIn(page);
  await page.goto('/settings');
  await expect(page.getByText(/Your Monitor subscription ended Jan 5, 2027\./)).toBeVisible();
  await expect(page.getByRole('link', { name: 'View Monitor history' })).toHaveAttribute('href', '/monitor');
  await expect(page.getByRole('button', { name: /Upgrade to Monitor/ })).toBeVisible();
});

test('Account Settings sends an unpaid plan to billing instead of a new Checkout', async ({ page, supabase }) => {
  supabase.withProfile({ tier: 'basic' }).seed({ subscriptions: [{ ...monitorSubscriptionRow(), status: 'unpaid' }] });
  await signIn(page);
  await page.goto('/settings');
  await expect(page.getByText(/Monitor is off because payments failed/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Manage billing' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Upgrade to Monitor/ })).toHaveCount(0);
});
