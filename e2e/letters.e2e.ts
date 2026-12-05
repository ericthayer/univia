import { test, expect, signIn } from './support/test';
import { LETTER_ID } from './support/fixtures';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

test('Analyze Letter uploads a PDF and shows the analysis', async ({ page, supabase }) => {
  await signIn(page);
  await page.goto('/letters');
  await expect(page.getByRole('heading', { level: 1, name: 'Analyze Demand Letters' })).toBeVisible();

  await page.locator('#file-upload-inline').setInputFiles({ name: 'demand-letter.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.getByRole('button', { name: 'Analyze Document' }).click();

  const results = page.getByRole('region', { name: 'Upload a demand letter' });
  await expect(results.getByRole('heading', { name: 'Analysis Results' })).toBeVisible();
  await expect(results.getByRole('region', { name: 'Summary' })).toContainText('not accessible to screen reader users');
  await expect(results.getByRole('region', { name: 'Extracted Details' })).toContainText('Jordan Example');
  const request = supabase.callsTo('/functions/v1/analyze-document').at(-1)?.body;
  expect(request).toMatchObject({ fileName: 'demand-letter.pdf', fileType: 'application/pdf' });
  expect(request?.fileContent).toBe(PDF.toString('base64'));
  // The original is kept so the saved letter can be reopened.
  await expect.poll(() => supabase.callsTo('/storage/v1/object/').length).toBeGreaterThan(0);
  expect(supabase.callsTo('/storage/v1/object/')[0].path).toContain(LETTER_ID);
  // The saved letter appears in the list once it reloads.
  await expect(page.getByRole('region', { name: 'Your Demand Letters' })).toContainText('Jordan Example');
});
