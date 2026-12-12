import { test, expect, signIn } from './support/test';
import { LETTER_ID, USER_ID } from './support/fixtures';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

test('Analyze Letter uploads a PDF, shows the analysis, and reopens it from the list', async ({ page, supabase }) => {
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

  // Coming back later: the saved letter reopens the original upload from storage.
  await page.reload();
  await page.getByRole('button', { name: 'View demand-letter.pdf' }).click();
  const viewer = page.getByRole('dialog', { name: 'demand-letter.pdf' });
  await expect(viewer.locator('iframe[title="demand-letter.pdf (PDF)"]')).toBeVisible();
  const signedPath = `/storage/v1/object/sign/demand-letters/${USER_ID}/${LETTER_ID}/demand-letter.pdf`;
  // The viewer loads the same bytes that were uploaded.
  await expect.poll(() => supabase.callsTo(signedPath).some((call) => call.method === 'GET')).toBe(true);
  expect(supabase.storage.get(`demand-letters/${USER_ID}/${LETTER_ID}/demand-letter.pdf`)?.body.equals(PDF)).toBe(true);

  await viewer.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(viewer).toBeHidden();
});

test('a signed-out visitor’s first letter appears in the list once saved', async ({ page, supabase }) => {
  await page.goto('/letters');
  await expect(page.getByRole('heading', { level: 1, name: 'Analyze Demand Letters' })).toBeVisible();
  expect(supabase.callsTo('/auth/v1/signup')).toHaveLength(0);

  await page.locator('#file-upload-inline').setInputFiles({ name: 'demand-letter.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.getByRole('button', { name: 'Analyze Document' }).click();

  await expect(page.getByRole('region', { name: 'Upload a demand letter' }).getByRole('heading', { name: 'Analysis Results' })).toBeVisible();
  expect(supabase.callsTo('/auth/v1/signup')).toHaveLength(1);
  await expect(page.getByRole('region', { name: 'Your Demand Letters' })).toContainText('Jordan Example');
});
