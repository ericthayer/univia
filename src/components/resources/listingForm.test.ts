import { describe, expect, it } from 'vitest';
import { changeCategory, emptyDraft, hasErrors, normalizeUrl, parseStates, toSubmission, validateDraft, type ListingDraft } from './listingForm';

const ALL_TERMS = ['accurate', 'no_plaintiff', 'no_overlays', 'terms'];

function attorney(overrides: Partial<ListingDraft> = {}): ListingDraft {
  const draft = emptyDraft('ada_attorney');
  return {
    ...draft,
    name: 'Example Counsel',
    description: 'Defends small businesses against ADA Title III demand letters and website suits.',
    website: 'counsel.example.org',
    states: 'ca, nv',
    services: ['demand_letter_defense'],
    credentials: [{ ...draft.credentials[0], identifier: '123456', jurisdiction: 'CA' }],
    attested: ALL_TERMS,
    ...overrides,
  };
}

describe('listingForm', () => {
  it('accepts a complete attorney application and builds the payload the RPC expects', () => {
    const draft = attorney({ languages: 'Spanish, , Spanish', contactEmail: ' intake@example.org ' });
    expect(hasErrors(validateDraft(draft, ALL_TERMS))).toBe(false);
    const payload = toSubmission(draft);
    expect(payload).toMatchObject({
      category: 'ada_attorney',
      website: 'https://counsel.example.org',
      contact_email: 'intake@example.org',
      service_states: ['CA', 'NV'],
      languages: ['Spanish'],
      credentials: [{ kind: 'bar', identifier: '123456', jurisdiction: 'CA' }],
      attest: true,
    });
    expect(payload.credentials[0]).not.toHaveProperty('verified_at');
  });

  it('flags each missing piece', () => {
    const errors = validateDraft(
      attorney({ name: '', description: 'Short', website: 'not a site', states: 'ZZ', services: [], attested: [] }),
      ALL_TERMS,
    );
    expect(Object.keys(errors).sort()).toEqual(['attested', 'description', 'name', 'services', 'states', 'website']);
    expect(errors.states).toContain('ZZ');
  });

  it('requires a state for a bar admission and a link for a portfolio', () => {
    const draft = attorney();
    const noState = validateDraft({ ...draft, credentials: [{ ...draft.credentials[0], jurisdiction: '' }] }, ALL_TERMS);
    expect(Object.values(noState.credentialRows ?? {})).toEqual([{ field: 'jurisdiction', message: 'Choose the state of admission.' }]);

    const auditor = changeCategory(draft, 'accessibility_auditor');
    const portfolio = { ...auditor.credentials[0], kind: 'portfolio' as const, identifier: 'Audits for retailers', url: '' };
    const rows = validateDraft({ ...auditor, services: ['manual_audit'], credentials: [portfolio] }, ['accurate']).credentialRows;
    expect(Object.values(rows ?? {})).toEqual([{ field: 'url', message: 'Add a link to the portfolio.' }]);
  });

  it('needs a service area unless the professional works remotely', () => {
    expect(validateDraft(attorney({ states: '' }), ALL_TERMS).states).toBeDefined();
    expect(validateDraft(attorney({ states: '', remote: true }), ALL_TERMS).states).toBeUndefined();
  });

  it('drops services and credentials that do not fit a new category', () => {
    const moved = changeCategory(attorney(), 'accessibility_auditor');
    expect(moved.services).toEqual([]);
    expect(moved.credentials).toHaveLength(1);
    expect(moved.credentials[0].kind).toBe('iaap_cpwa');
  });

  it('normalises states and links', () => {
    expect(parseStates('ca nv, CA')).toEqual(['CA', 'NV']);
    expect(normalizeUrl('http://example.com')).toBe('https://example.com');
    expect(normalizeUrl('example.com/about')).toBe('https://example.com/about');
    expect(normalizeUrl('HTTPS://Example.COM/Our-Work?x=Y')).toBe('https://example.com/Our-Work?x=Y');
  });

  it('limits languages to what the server accepts', () => {
    const many = Array.from({ length: 11 }, (_, index) => `Language ${index}`).join(', ');
    expect(validateDraft(attorney({ languages: many }), ALL_TERMS).languages).toBeDefined();
    expect(validateDraft(attorney({ languages: 'Spanish, Mandarin' }), ALL_TERMS).languages).toBeUndefined();
  });
});
