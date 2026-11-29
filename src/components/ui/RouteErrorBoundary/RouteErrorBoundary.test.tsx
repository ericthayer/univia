import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';
import { RouteErrorBoundary } from './RouteErrorBoundary';
import { isChunkLoadError } from './isChunkLoadError';

let shouldThrow: Error | null = null;
function Bomb() {
  if (shouldThrow) throw shouldThrow;
  return <p>Page content</p>;
}

describe('RouteErrorBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    shouldThrow = null;
    vi.restoreAllMocks();
  });

  it('replaces a crashed route with a message and recovers on retry', async () => {
    shouldThrow = new Error('boom');
    const user = userEvent.setup();
    renderWithTheme(
      <RouteErrorBoundary>
        <Bomb />
      </RouteErrorBoundary>,
    );
    const heading = screen.getByRole('heading', { level: 1, name: 'This screen hit a snag' });
    expect(heading).toHaveFocus();

    shouldThrow = null;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Page content')).toBeInTheDocument();
  });

  it('asks for a reload when a route chunk is missing after a deploy', () => {
    shouldThrow = new TypeError('Failed to fetch dynamically imported module: https://univia.help/assets/Pricing-abc123.js');
    renderWithTheme(
      <RouteErrorBoundary>
        <Bomb />
      </RouteErrorBoundary>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Univia was just updated' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reload page/ })).toBeInTheDocument();
  });

  it('clears the error when the reset key changes', () => {
    shouldThrow = new Error('boom');
    const { rerender } = renderWithTheme(
      <RouteErrorBoundary resetKey="/a">
        <Bomb />
      </RouteErrorBoundary>,
    );
    expect(screen.getByRole('heading', { name: 'This screen hit a snag' })).toBeInTheDocument();
    shouldThrow = null;
    rerender(
      <RouteErrorBoundary resetKey="/b">
        <Bomb />
      </RouteErrorBoundary>,
    );
    expect(screen.getByText('Page content')).toBeInTheDocument();
  });
});

describe('isChunkLoadError', () => {
  it.each([
    ['Chrome', 'Failed to fetch dynamically imported module: /assets/x.js'],
    ['Safari', 'Importing a module script failed.'],
    ['Firefox', 'error loading dynamically imported module'],
  ])('matches the %s message', (_browser, message) => {
    expect(isChunkLoadError(new TypeError(message))).toBe(true);
  });

  it('ignores ordinary errors', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false);
  });
});
