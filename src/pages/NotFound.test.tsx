import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { renderWithTheme } from '../test/renderWithTheme';
import NotFound from './NotFound';

describe('NotFound', () => {
  it('names the missing path and links back into the app', () => {
    renderWithTheme(
      <MemoryRouter initialEntries={['/no-such-page']}>
        <NotFound />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'This page wandered off' })).toBeInTheDocument();
    expect(screen.getByText('/no-such-page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Go to dashboard/ })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Visit Help Center' })).toHaveAttribute('href', '/help');
  });

  it('keeps the page out of search indexes', () => {
    renderWithTheme(
      <MemoryRouter initialEntries={['/x']}>
        <NotFound />
      </MemoryRouter>,
    );
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  });
});
