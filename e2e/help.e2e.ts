import { test, expect } from './support/test';

test.describe('help center', () => {
  test('search finds an article and opens it', async ({ page }) => {
    await page.goto('/help');
    const search = page.getByRole('searchbox', { name: 'Search help center' });
    await search.fill('contrast');
    await search.press('Enter');

    await expect(page).toHaveURL(/\/help\?q=contrast$/);
    // The field stays mounted, so keyboard users can refine the search.
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('contrast');
    await expect(page.getByRole('status').filter({ hasText: 'found' })).toHaveText(
      /^Results for “contrast”: \d+ articles? found$/,
    );
    const results = page.getByRole('region', { name: 'Results for “contrast”' });
    await results.getByRole('link', { name: 'Read article: Meeting color contrast requirements' }).click();

    await expect(page).toHaveURL(/\/help\/color-contrast$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Meeting color contrast requirements' })).toBeVisible();
    await expect(page.getByRole('article', { name: 'Meeting color contrast requirements' })).toContainText('4.5:1');
  });

  test('a common topic and a category list their articles, and Clear resets', async ({ page }) => {
    await page.goto('/help');
    await page.getByRole('link', { name: 'Search for keyboard navigation' }).click();
    await expect(page.getByRole('region', { name: 'Results for “keyboard navigation”' })).toContainText(
      'How to test keyboard navigation',
    );
    // A topic link refills the search field from the URL.
    await expect(page.getByRole('searchbox', { name: 'Search help center' })).toHaveValue('keyboard navigation');

    await page.getByRole('link', { name: 'View Demand letters help articles' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'found' })).toHaveText('Demand letters: 2 articles found');
    const category = page.getByRole('region', { name: 'Demand letters' });
    await expect(category.getByRole('link', { name: 'Read article: Analyze a demand letter' })).toBeVisible();

    await category.getByRole('link', { name: 'Clear' }).click();
    await expect(page).toHaveURL(/\/help$/);
    await expect(page.getByRole('region', { name: 'Demand letters' })).toHaveCount(0);
  });

  test('featured articles link to their page and back to the category', async ({ page }) => {
    await page.goto('/help');
    await page.getByRole('link', { name: 'Read article: Writing effective alt text' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Writing effective alt text' })).toBeVisible();
    await page.getByRole('link', { name: 'Fixing issues' }).click();
    await expect(page).toHaveURL(/\/help\?category=remediation$/);
  });

  test('an unknown article shows the not found page', async ({ page }) => {
    await page.goto('/help/no-such-article');
    await expect(page.getByRole('heading', { name: 'This page wandered off' })).toBeVisible();
  });
});
