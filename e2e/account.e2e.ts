import type { Page } from '@playwright/test';
import { test, expect, signIn } from './support/test';

/** supabase-js keeps the session in localStorage under `sb-<project>-auth-token`. */
function storedSessionKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => Object.keys(window.localStorage).filter((key) => key.endsWith('-auth-token')));
}

test('deleting the account from the Danger Zone signs out', async ({ page, supabase }) => {
  await signIn(page);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Account Settings' })).toBeVisible();
  expect(await storedSessionKeys(page)).toHaveLength(1);

  await page.getByRole('button', { name: 'Delete Account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
  const confirm = dialog.getByRole('button', { name: 'Delete account' });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('textbox', { name: 'Type DELETE to confirm' }).fill('DELETE');
  await confirm.click();

  const done = page.getByRole('dialog', { name: 'Account deleted' });
  await expect(done).toBeVisible();
  expect(supabase.callsTo('/functions/v1/delete-account').at(-1)?.body).toEqual({ confirm: 'DELETE' });
  await done.getByRole('button', { name: 'Done' }).click();

  // Signed out: Done lands on Home and the stored session is gone.
  await expect.poll(() => new URL(page.url()).pathname).toBe('/');
  await expect.poll(() => storedSessionKeys(page)).toEqual([]);
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
});
