import { screen } from '@testing-library/react';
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

const renderDirectory = () =>
  renderWithTheme(
    <MemoryRouter>
      <ResourceDirectory />
    </MemoryRouter>
  );

describe('ResourceDirectory', () => {
  it('shows the in-review state, not a no-match state, when the directory is empty', async () => {
    mockRows = [];
    renderDirectory();
    expect(await screen.findByText('Vetted listings are on the way')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('renders listings with working contact links', async () => {
    mockRows = [
      {
        id: 'r1',
        category: 'ada_attorney',
        name: 'Example Counsel',
        organization: null,
        description: 'Defends small businesses against ADA Title III demand letters.',
        website: 'https://example.com',
        contact_email: 'intake@example.com',
        phone: null,
        location: null,
        service_states: ['CA', 'NV'],
        remote: false,
        services: ['demand_letter_defense'],
        languages: [],
        pricing_note: null,
        pro_bono: false,
        credentials: [{ kind: 'bar', identifier: '123456', jurisdiction: 'CA', verified_at: '2026-12-12' }],
        approved_at: '2026-12-12',
      },
    ];
    renderDirectory();
    expect(await screen.findByRole('heading', { name: 'Example Counsel' })).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith('list_professional_listings');
    expect(screen.getByText('ADA defense attorney')).toBeInTheDocument();
    expect(screen.getByText('CA, NV')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Demand letter defense')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Contact Example Counsel/ })).toHaveAttribute(
      'href',
      'mailto:intake@example.com'
    );
    expect(screen.getByRole('link', { name: /Website for Example Counsel/ })).toHaveAttribute('target', '_blank');
  });
});
