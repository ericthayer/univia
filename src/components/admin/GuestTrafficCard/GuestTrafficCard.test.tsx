import { screen } from '@testing-library/react';
import { renderWithTheme } from '../../../test/renderWithTheme';
import { describe, expect, it } from 'vitest';
import { GuestTrafficCard } from './GuestTrafficCard';
import { summarizeGuestTraffic } from '../../../utils/guestTraffic';

describe('GuestTrafficCard', () => {
  it('shows likely people and each segment with its share', () => {
    const summary = summarizeGuestTraffic([
      { segment: 'browser', guests: 10, active: 3 },
      { segment: 'lighthouse', guests: 30, active: 0 },
    ]);
    renderWithTheme(<GuestTrafficCard summary={summary} days={30} />);

    expect(screen.getByRole('region', { name: 'Guest traffic' })).toHaveTextContent('Last 30 days · 40 guests');
    expect(screen.getByText('10 likely people')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Lighthouse runs: 75% of guests' })).toBeInTheDocument();
    expect(screen.getByText('25% · 3 saved work')).toBeInTheDocument();
  });

  it('shows the error instead of the breakdown', () => {
    renderWithTheme(<GuestTrafficCard summary={null} days={30} error="Guest traffic could not be loaded." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Guest traffic could not be loaded.');
  });
});
