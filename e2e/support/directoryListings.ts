import type { Row } from './fixtures';

/** Five approved listings, enough to open the public directory. */
const publicListing = (id: number, overrides: Row): Row => ({
  id: `72000000-0000-4000-8000-00000000000${id}`,
  category: 'accessibility_auditor', name: `Listing ${id}`, organization: null,
  description: 'Manual WCAG 2.2 audits with screen reader testing and VPAT/ACR reports.',
  website: `https://listing${id}.example.org`, contact_email: null, phone: null, location: null,
  service_states: [], remote: true, services: ['manual_audit'], languages: [], pricing_note: null, pro_bono: false,
  credentials: [{ kind: 'iaap_cpwa', identifier: 'Certificant', verified_at: '2026-12-12T00:00:00Z' }],
  approved_at: '2026-12-12T00:00:00Z',
  ...overrides,
});

export const PUBLIC_LISTINGS: Row[] = [
  publicListing(1, {
    category: 'ada_attorney', name: 'Example Counsel', location: 'Austin, TX', service_states: ['TX'], remote: false,
    description: 'Defends small businesses against ADA Title III demand letters and website suits.',
    contact_email: 'intake@counsel.example.org', services: ['demand_letter_defense', 'litigation_defense'],
    credentials: [{ kind: 'bar', identifier: '24000000', jurisdiction: 'TX', verified_at: '2026-12-12T00:00:00Z' }],
  }),
  publicListing(2, { name: 'Example Audits', pricing_note: 'Fixed-fee audits' }),
  publicListing(3, {
    category: 'remediation_developer', name: 'Example Remediation', remote: false, service_states: ['CA'],
    services: ['code_remediation'], credentials: [
      { kind: 'iaap_was', identifier: 'Dev', verified_at: '2026-12-12T00:00:00Z' },
      { kind: 'portfolio', identifier: 'Retail fixes', url: 'https://listing3.example.org/work', verified_at: '2026-12-12T00:00:00Z' },
    ],
  }),
  publicListing(4, { category: 'accessibility_consultant', name: 'Example Consulting', services: ['policy_program', 'training'], pro_bono: true }),
  publicListing(5, { name: 'Northwest Audits', remote: false, service_states: ['WA', 'OR'] }),
];
