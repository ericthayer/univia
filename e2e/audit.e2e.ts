import { test, expect, signIn } from './support/test';
import { AUDIT_SESSION_ID, AUDITED_URL } from './support/fixtures';

test('Site Audit runs an audit and shows the results', async ({ page, supabase }) => {
  await signIn(page);
  await page.goto('/audit');
  await expect(page.getByRole('heading', { level: 1, name: 'Web Accessibility Audit' })).toBeVisible();

  await page.getByRole('textbox', { name: 'Website Address' }).fill('example.com');
  await page.getByRole('button', { name: 'Run Audit' }).click();

  await expect(page).toHaveURL(new RegExp(`/audit/${AUDIT_SESSION_ID}$`));
  expect(supabase.callsTo('/functions/v1/run-lighthouse-audit').at(-1)?.body).toEqual({ url: AUDITED_URL });
  await expect(page.getByRole('main')).toContainText(AUDITED_URL.replace(/\/$/, ''));
  await expect(page.getByText('Images must have alternate text').first()).toBeVisible();
});
