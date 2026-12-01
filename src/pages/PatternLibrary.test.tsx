import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../test/renderWithTheme';
import { PATTERN_GROUPS } from '../components/patternLibrary/patternCatalog';

// Monitor rows import the service module; nothing here should reach Supabase.
vi.mock('../services/supabaseClient', () => ({ supabase: {} }));

import PatternLibrary from './PatternLibrary';

function renderPage() {
  return renderWithTheme(
    <MemoryRouter>
      <PatternLibrary />
    </MemoryRouter>,
  );
}

describe('PatternLibrary', () => {
  beforeAll(() => {
    // jsdom has no layout, so no scrollIntoView.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('renders an anchor target and an index link for every catalog entry', () => {
    const { container } = renderPage();
    const nav = screen.getByRole('navigation', { name: 'Pattern index' });
    for (const group of PATTERN_GROUPS) {
      expect(container.querySelector(`section#${group.id}`)).not.toBeNull();
      for (const entry of group.entries) {
        expect(container.querySelector(`article#${entry.id}`)).not.toBeNull();
        expect(within(nav).getByRole('link', { name: entry.title })).toHaveAttribute('href', `#${entry.id}`);
      }
    }
  });

  it('shows the release version, not the package.json placeholder', () => {
    renderPage();
    expect(screen.getByText(/^Version \d+\.\d+\.\d+/)).toBeInTheDocument();
  });

  it('filters the index and announces the count', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('Search patterns'), 'destructive');
    const nav = screen.getByRole('navigation', { name: 'Pattern index' });
    expect(within(nav).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('1 pattern')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByLabelText('Search patterns')).toHaveValue('');
  });

  it('marks the chosen pattern as the current location', async () => {
    const user = userEvent.setup();
    renderPage();
    const link = within(screen.getByRole('navigation', { name: 'Pattern index' })).getByRole('link', { name: 'Issue tracker row' });
    await user.click(link);
    expect(link).toHaveAttribute('aria-current', 'location');
    expect(window.location.hash).toBe('#issue-row');
  });

  it('ignores a malformed fragment instead of crashing', () => {
    window.history.replaceState(null, '', '/pattern-library#%');
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Pattern Library' })).toBeInTheDocument();
  });

  it('highlights the first entry of a group deep link', () => {
    window.history.replaceState(null, '', '/pattern-library#monitor');
    renderPage();
    const nav = screen.getByRole('navigation', { name: 'Pattern index' });
    expect(within(nav).getByRole('link', { name: 'Scan history table' })).toHaveAttribute('aria-current', 'location');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });
});
