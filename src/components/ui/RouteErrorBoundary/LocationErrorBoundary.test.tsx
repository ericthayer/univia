import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';
import { LocationErrorBoundary } from './LocationErrorBoundary';

function Page() {
  const { search } = useLocation();
  if (search === '?site=broken') throw new Error('boom');
  return <p>Site {search}</p>;
}

describe('LocationErrorBoundary', () => {
  afterEach(() => vi.restoreAllMocks());

  it('recovers on a query-only navigation', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    renderWithTheme(
      <MemoryRouter initialEntries={['/monitor?site=broken']}>
        <Link to="/monitor?site=ok">Other site</Link>
        <LocationErrorBoundary>
          <Page />
        </LocationErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'This screen hit a snag' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Other site' }));
    expect(screen.getByText('Site ?site=ok')).toBeInTheDocument();
  });
});
