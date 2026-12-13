import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { renderWithTheme } from '../../test/renderWithTheme';
import Footer from './Footer';

const renderFooter = () =>
  renderWithTheme(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>
  );

describe('Footer', () => {
  it('groups links under Product, Support and Legal headings', () => {
    renderFooter();
    const nav = screen.getByRole('navigation', { name: 'Footer' });
    const product = within(nav).getByRole('region', { name: 'Product' });
    expect(within(product).getByRole('link', { name: 'Pricing' })).toHaveAttribute('href', '/pricing');
    expect(within(product).getByRole('link', { name: 'Site Audit' })).toHaveAttribute('href', '/audit');
    const support = within(nav).getByRole('region', { name: 'Support' });
    expect(within(support).getByRole('link', { name: 'Resources' })).toHaveAttribute('href', '/resources');
    expect(within(support).getByRole('link', { name: 'Help Center' })).toHaveAttribute('href', '/help');
    const legal = within(nav).getByRole('region', { name: 'Legal' });
    expect(within(legal).getByRole('button', { name: 'Terms' })).toBeInTheDocument();
    expect(within(legal).getByRole('button', { name: 'Privacy' })).toBeInTheDocument();
  });

  it('opens the Privacy dialog from the Legal group', async () => {
    renderFooter();
    await userEvent.click(screen.getByRole('button', { name: 'Privacy' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('links the version label to the pattern library', () => {
    renderFooter();
    expect(screen.getByRole('link', { name: /^Version / })).toHaveAttribute('href', '/pattern-library');
  });
});
