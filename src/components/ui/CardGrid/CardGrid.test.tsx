import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardGrid } from './CardGrid';

describe('CardGrid', () => {
  it('renders a list with one item per card', () => {
    render(
      <CardGrid aria-label="Plans">
        <article>Free</article>
        <article>Monitor</article>
        {false}
        <article>Agency</article>
      </CardGrid>,
    );
    const list = screen.getByRole('list', { name: 'Plans' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).getAllByRole('article')).toHaveLength(3);
  });

  it('renders plain divs when the cards are not a list', () => {
    render(
      <CardGrid component="div" aria-busy aria-label="Loading">
        <p>One</p>
        <p>Two</p>
      </CardGrid>,
    );
    expect(screen.queryByRole('list')).toBeNull();
    const grid = screen.getByLabelText('Loading');
    expect(grid).toHaveAttribute('aria-busy', 'true');
    expect(grid.children).toHaveLength(2);
    expect(grid.children[0].tagName).toBe('DIV');
  });
});
