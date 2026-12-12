import { test, expect, signIn } from './support/test';
import type { Row } from './support/fixtures';
import { PUBLIC_LISTINGS } from './support/directoryListings';


test.describe('professional directory', () => {
  test('the directory opens once five listings are approved and filters by area', async ({ page, supabase }) => {
    supabase.onRpc('list_professional_listings', () => PUBLIC_LISTINGS);
    await page.goto('/resources');
    await expect(page.getByRole('article', { name: 'Example Counsel' })).toBeVisible();
    await expect(page.getByRole('article', { name: 'Example Counsel' }).getByText('Bar: TX')).toBeVisible();

    await page.getByRole('combobox', { name: 'Area' }).click();
    await page.getByRole('option', { name: 'California' }).click();
    await expect(page.getByRole('article', { name: 'Example Remediation' })).toBeVisible();
    await expect(page.getByRole('article', { name: 'Example Counsel' })).toHaveCount(0);
    await expect(page.getByRole('article', { name: 'Northwest Audits' })).toHaveCount(0);
    await expect(page.getByRole('article', { name: 'Example Audits' })).toBeVisible();
  });

  test('signed-out visitors are asked to sign in before applying', async ({ page }) => {
    await page.goto('/resources');
    await page.getByRole('link', { name: 'Apply to be listed' }).click();
    await expect(page).toHaveURL(/\/resources\/apply$/);
    await expect(page.getByRole('heading', { level: 1, name: 'List your practice' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sign in to apply' })).toBeVisible();
  });

  test('a professional applies and sees the listing waiting for review', async ({ page, supabase }) => {
    let listing: Row | null = null;
    supabase.onRpc('my_professional_listing', () => listing);
    supabase.onRpc('submit_professional_listing', (args) => {
      const submitted = args.p_listing as Row;
      listing = {
        ...submitted,
        id: '71000000-0000-4000-8000-000000000001',
        status: 'pending_review',
        organization: null,
        contact_email: null,
        phone: null,
        location: null,
        pricing_note: null,
        submitted_at: '2026-12-12T18:00:00Z',
        updated_at: '2026-12-12T18:00:00Z',
        created_at: '2026-12-12T18:00:00Z',
        reviewed_at: null,
        review_note: null,
        approved_at: null,
        reconfirm_by: null,
        reconfirm_open: false,
        lapsed: false,
      };
      return 'pending_review';
    });

    await signIn(page);
    await page.goto('/resources/apply');
    await expect(page.getByRole('heading', { name: 'Apply' })).toBeVisible();

    await page.getByRole('radio', { name: 'Accessibility auditor' }).check();
    await page.getByRole('textbox', { name: /Name or firm/ }).fill('Example Audits');
    await page.getByRole('textbox', { name: /^Website/ }).fill('audits.example.org');
    await page
      .getByRole('textbox', { name: /What you help with/ })
      .fill('Manual WCAG 2.2 audits with screen reader testing and VPAT/ACR reports.');
    await page.getByRole('checkbox', { name: 'I also work remotely, anywhere in the US' }).check();
    await page.getByRole('checkbox', { name: 'Manual WCAG audit' }).check();
    await page.getByRole('textbox', { name: 'Name on the certificate' }).fill('Jane Example');
    const terms = page.getByRole('group', { name: 'Listing terms' }).getByRole('checkbox');
    for (const term of await terms.all()) await term.check();
    await expect(page.getByRole('checkbox', { name: /do not file ADA Title III/ })).toHaveCount(0);
    await page.getByRole('button', { name: /Submit for review/ }).click();

    await expect(page.getByRole('heading', { name: 'Example Audits is waiting for review' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Submitted for review' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Update your listing' })).toBeVisible();
    const sent = supabase.callsTo('/rest/v1/rpc/submit_professional_listing').at(-1)?.body as Row;
    expect(sent.p_listing).toMatchObject({
      category: 'accessibility_auditor',
      website: 'https://audits.example.org',
      remote: true,
      services: ['manual_audit'],
      credentials: [{ kind: 'iaap_cpwa', identifier: 'Jane Example' }],
      attest: true,
    });
  });
});

test.describe('directory review', () => {
  test('an admin approves a listing with the credential they checked', async ({ page, supabase }) => {
    supabase.withProfile({ is_admin: true });
    let status = 'pending_review';
    supabase.onRpc('admin_list_professional_listings', (args) =>
      (args.p_filter === 'live') === (status === 'approved')
        ? [{
            id: '71000000-0000-4000-8000-000000000002', owner_user_id: '00000000-0000-4000-8000-0000000000bb',
            account_email: 'counsel@example.org', account_name: 'Sam Counsel', category: 'ada_attorney',
            name: 'Example Counsel', organization: null,
            description: 'Defends small businesses against ADA Title III demand letters and website suits.',
            website: 'https://counsel.example.org', contact_email: null, phone: null, location: 'Austin, TX',
            service_states: ['TX'], remote: false, services: ['demand_letter_defense'], languages: [],
            pricing_note: null, pro_bono: false,
            credentials: [{ kind: 'bar', identifier: '24000000', jurisdiction: 'TX' }],
            attestation_version: '2026-12-12', attested_at: '2026-12-12T18:00:00Z', status,
            submitted_at: '2026-12-12T18:00:00Z', reviewed_at: null, review_note: null, approved_at: null, reconfirm_by: null,
          }]
        : [],
    );
    supabase.onRpc('admin_decide_professional_listing', (args) => {
      status = 'approved';
      return args.p_decision === 'approve' ? 'approved' : String(args.p_decision);
    });

    await signIn(page);
    await page.goto('/admin/directory');
    const card = page.getByRole('article', { name: 'Example Counsel' });
    await expect(card).toBeVisible();
    await card.getByRole('checkbox', { name: /Bar admission · Texas · 24000000/ }).check();
    await card.getByRole('button', { name: 'Approve' }).click();

    await expect(page.getByText('No listings are waiting.')).toBeVisible();
    expect(supabase.callsTo('/rest/v1/rpc/admin_decide_professional_listing').at(-1)?.body).toEqual({
      p_id: '71000000-0000-4000-8000-000000000002',
      p_decision: 'approve',
      p_verified: [0],
      p_note: null,
      p_reviewed_credentials: [{ kind: 'bar', identifier: '24000000', jurisdiction: 'TX' }],
    });
  });
});
