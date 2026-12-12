import { readFile } from 'node:fs/promises';
import { test, expect, signIn } from './support/test';
import { profileRow } from './support/fixtures';

test('User Management bulk bar exports the selected users as CSV', async ({ page, supabase }) => {
  supabase.tables.user_profiles = [
    { ...profileRow(), is_admin: true },
    { ...profileRow(), id: '00000000-0000-4000-8000-0000000000aa', email: 'ada@example.com', full_name: 'Ada Lovelace', tier: 'basic' },
  ];
  await signIn(page);
  await page.goto('/admin/users?view=table');
  await expect(page.getByRole('grid')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Guest traffic' })).toContainText('4 likely people');

  await page.getByRole('row', { name: /Ada Lovelace/ }).getByRole('checkbox', { name: 'Select row' }).check();
  const bar = page.getByRole('toolbar', { name: 'Bulk actions' });
  await expect(bar).toContainText('1 selected');
  // Only controls that do something are offered (#106).
  await expect(bar.getByRole('button')).toHaveText(['Export']);

  const download = page.waitForEvent('download');
  await bar.getByRole('button', { name: 'Export selected users as CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^univia-users-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = (await readFile(await file.path())).toString('utf8').replace(/^\uFEFF/, '');
  expect(csv.split('\r\n')).toEqual([
    'Name,Email,Plan,Status,Audits,Last active,Joined',
    expect.stringMatching(/^Ada Lovelace,ada@example\.com,Free,active,0,/),
  ]);
});
