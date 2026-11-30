import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../test/renderWithTheme';

let mockIsRegistered = true;
let mockLoading = false;

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1' },
    isRegistered: mockIsRegistered,
    loading: mockLoading,
    profile: mockIsRegistered ? { id: 'user-1', tier: 'basic' } : null,
  }),
}));

import Pricing from './Pricing';

function renderPricing() {
  return renderWithTheme(
    <MemoryRouter>
      <Pricing />
    </MemoryRouter>
  );
}

function planCard(name: string): HTMLElement {
  const card = screen.getByRole('heading', { level: 2, name }).closest('article');
  if (!card) throw new Error(`No card for ${name}`);
  return card;
}

describe('Pricing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockIsRegistered = true;
    mockLoading = false;
  });

  it('explains that Monitor is not on sale yet, without a browser alert', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    const user = userEvent.setup();
    renderPricing();

    const monitor = planCard('Monitor');
    const status = within(monitor).getByRole('status');
    expect(status).toBeEmptyDOMElement();

    await user.click(within(monitor).getByRole('button', { name: /upgrade/i }));

    expect(status).toHaveTextContent("Monitor isn't on sale yet.");
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('sends Agency enquiries to the contact address', () => {
    renderPricing();

    const link = within(planCard('Agency')).getByRole('link', { name: /contact us/i });
    expect(link).toHaveAttribute('href', 'mailto:hello@univia.help?subject=Univia%20Agency');
  });

  it('lists only built features as available; the rest are marked coming soon', () => {
    renderPricing();

    const agency = planCard('Agency');
    const apiItem = within(agency).getByText(/API access and webhooks/).closest('li');
    expect(apiItem).toHaveTextContent('(coming soon)');
    expect(within(agency).queryByText(/Unlimited audits/)).not.toBeInTheDocument();

    const monitor = planCard('Monitor');
    const extraSites = within(monitor).getByText(/Extra sites/).closest('li');
    expect(extraSites).toHaveTextContent('(coming soon)');

    // Shipped Monitor features read as available.
    for (const shipped of [/Weekly scans/, /Email alerts/, /Fix tracker/, /Remediation Record/, /statement generator/]) {
      expect(within(monitor).getByText(shipped).closest('li')).not.toHaveTextContent('(coming soon)');
    }
  });

  it('shows signed-out visitors what a free account adds, with sign-up and sign-in links', () => {
    mockIsRegistered = false;
    renderPricing();

    const section = screen.getByRole('region', { name: /get more out of univia for free/i });
    expect(within(section).getByRole('table')).toHaveTextContent('Unlimited');
    expect(within(section).getByRole('link', { name: /create a free account/i })).toHaveAttribute('href', '/signup');
    expect(within(section).getByRole('link', { name: /^sign in/i })).toHaveAttribute('href', '/signin');
  });

  it('holds plan buttons and the sign-up section while a session is restoring', () => {
    mockIsRegistered = false;
    mockLoading = true;
    renderPricing();

    expect(within(planCard('Free')).getByRole('button')).toBeDisabled();
    expect(within(planCard('Monitor')).getByRole('button', { name: /upgrade/i })).toBeDisabled();
    expect(screen.queryByRole('region', { name: /get more out of univia for free/i })).not.toBeInTheDocument();
  });

  it('hides the sign-up section for signed-in users', () => {
    renderPricing();
    expect(screen.queryByRole('region', { name: /get more out of univia for free/i })).not.toBeInTheDocument();
  });

  it('offers the free Education and Nonprofit & School plans with links to apply', () => {
    renderPricing();

    const section = screen.getByRole('region', { name: 'Free for education and nonprofits' });
    expect(within(section).getByRole('heading', { level: 3, name: 'Education' })).toBeInTheDocument();
    expect(within(section).getByRole('heading', { level: 3, name: 'Nonprofit & School' })).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Apply for the Education plan' })).toHaveAttribute('href', '/programs?track=educator');
    expect(within(section).getByRole('link', { name: 'Apply for the Nonprofit & School plan' })).toHaveAttribute('href', '/programs?track=organization');
    expect(section).not.toHaveTextContent(/complian(t|ce)|lawsuit/i);
  });
});
