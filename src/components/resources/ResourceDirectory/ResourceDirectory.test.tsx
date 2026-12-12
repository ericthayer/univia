import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';
import type { ProfessionalResource } from '../../../types';

let mockRows: ProfessionalResource[] = [];

const rpc = vi.fn((name: string) => Promise.resolve({ data: name === 'list_professional_listings' ? mockRows : null, error: null }));

vi.mock('../../../services/supabaseClient', () => ({
  supabase: { rpc: (name: string) => rpc(name) },
}));

import { ResourceDirectory } from './ResourceDirectory';

const renderDirectory = (url = '/resources') =>
  renderWithTheme(
    <MemoryRouter initialEntries={[url]}>
      <ResourceDirectory />
    </MemoryRouter>
  );

const listing = (overrides: Partial<ProfessionalResource>): ProfessionalResource => ({
  id: 'r0',
  category: 'accessibility_auditor',
  name: 'Example Audits',
  organization: null,
  description: 'Manual WCAG 2.2 audits with screen reader testing and VPAT/ACR reports.',
  website: 'https://audits.example.org',
  contact_email: null,
  phone: null,
  location: null,
  service_states: [],
  remote: true,
  services: ['manual_audit'],
  languages: [],
  pricing_note: null,
  pro_bono: false,
  credentials: [{ kind: 'iaap_cpwa', identifier: 'Jane Example', verified_at: '2026-12-12' }],
  approved_at: '2026-12-12',
  ...overrides,
});

const attorney = listing({
  id: 'r1',
  category: 'ada_attorney',
  name: 'Example Counsel',
  description: 'Defends small businesses against ADA Title III demand letters.',
  website: 'https://example.com',
  contact_email: 'intake@example.com',
  service_states: ['CA', 'NV'],
  remote: false,
  services: ['demand_letter_defense'],
  credentials: [{ kind: 'bar', identifier: '123456', jurisdiction: 'CA', verified_at: '2026-12-12' }],
});

const others = [
  listing({ id: 'r2', name: 'Remote Audits' }),
  listing({ id: 'r3', name: 'Texas Remediation', category: 'remediation_developer', remote: false, service_states: ['TX'], services: ['code_remediation'] }),
  listing({ id: 'r4', name: 'Remote Counsel', category: 'ada_attorney', remote: true, service_states: [], services: ['demand_letter_defense'], credentials: [{ kind: 'bar', identifier: '9', jurisdiction: 'NY', verified_at: '2026-12-12' }] }),
  listing({ id: 'r5', name: 'Policy Consulting', category: 'accessibility_consultant', services: ['policy_program'] }),
];

describe('ResourceDirectory', () => {
  it('shows the in-review state, not a no-match state, when the directory is empty', async () => {
    mockRows = [];
    renderDirectory();
    expect(await screen.findByText('Vetted listings are on the way')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('keeps the directory hidden until five listings are approved', async () => {
    mockRows = [attorney, ...others.slice(0, 3)];
    renderDirectory();
    expect(await screen.findByText('Vetted listings are on the way')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Example Counsel' })).not.toBeInTheDocument();
  });

  it('renders listings with checked credentials, contact links and a report link', async () => {
    mockRows = [attorney, ...others];
    renderDirectory();
    const card = within(await screen.findByRole('article', { name: 'Example Counsel' }));
    expect(rpc).toHaveBeenCalledWith('list_professional_listings');
    expect(card.getByText('ADA defense attorney')).toBeInTheDocument();
    expect(card.getByText('CA, NV')).toBeInTheDocument();
    expect(card.getByText('Bar admission in California, checked by Univia')).toBeInTheDocument();
    expect(card.getByText('Demand letter defense')).toBeInTheDocument();
    expect(card.getByRole('link', { name: /Contact Example Counsel/ })).toHaveAttribute('href', 'mailto:intake@example.com');
    expect(card.getByRole('link', { name: /Website for Example Counsel/ })).toHaveAttribute('target', '_blank');
    expect(card.getByRole('link', { name: /Report this listing.*Example Counsel/ }).getAttribute('href')).toMatch(
      /^mailto:hello@univia\.help\?subject=Report%20a%20directory%20listing%3A%20Example%20Counsel/
    );
  });

  it('filters by area: remote auditors serve every state, attorneys only their own', async () => {
    mockRows = [attorney, ...others];
    const user = userEvent.setup();
    renderDirectory();
    await screen.findByRole('article', { name: 'Example Counsel' });

    await user.click(screen.getByRole('combobox', { name: 'Area' }));
    await user.click(screen.getByRole('option', { name: 'California' }));

    const names = screen.getAllByRole('article').map((article) => within(article).getByRole('heading').textContent);
    expect(names).toEqual(['Example Counsel', 'Remote Audits', 'Policy Consulting']);
    expect(screen.getByText('3 of 5 professionals shown')).toBeInTheDocument();
  });

  it('reads the area from the URL and matches attorneys by checked bar admission', async () => {
    mockRows = [attorney, ...others];
    renderDirectory('/resources?area=ny');
    await screen.findByRole('article', { name: 'Remote Counsel' });
    const names = screen.getAllByRole('article').map((article) => within(article).getByRole('heading').textContent);
    expect(names).toEqual(['Remote Audits', 'Remote Counsel', 'Policy Consulting']);
    expect(screen.getByRole('combobox', { name: 'Area' })).toHaveTextContent('New York');
  });
});
