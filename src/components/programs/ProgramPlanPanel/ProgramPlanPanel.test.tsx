import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { renderWithTheme } from '../../../test/renderWithTheme';
import type { ProgramMembership, ProgramStatus } from '../../../services/programs.service';
import { ProgramPlanPanel } from './ProgramPlanPanel';
import { describeProgramPlan, renewalOpensAt } from './describeProgramPlan';

const EMPTY: ProgramStatus = { membership: null, application: null, last_closed: null };

const educator: ProgramMembership = {
  track: 'educator',
  org_name: 'State University',
  approved_at: '2026-11-29T12:00:00Z',
  expires_at: '2027-11-29T12:00:00Z',
  site_limit: 1,
  renewal_open: false,
};

const active: ProgramStatus = { ...EMPTY, membership: educator };
const renewalOpen: ProgramStatus = {
  ...EMPTY,
  membership: { ...educator, track: 'organization', site_limit: 3, renewal_open: true },
};
const expired: ProgramStatus = {
  ...EMPTY,
  last_closed: {
    track: 'educator',
    org_name: 'State University',
    status: 'expired',
    decision_note: null,
    closed_at: '2026-11-29T12:00:00Z',
    expires_at: '2027-11-29T12:00:00Z',
  },
};
const advent: ProgramStatus = { ...EMPTY, membership: { ...educator, track: 'advent', renewal_open: true } };

function renderPanel(status: ProgramStatus | null) {
  return renderWithTheme(
    <MemoryRouter>
      <ProgramPlanPanel status={status} />
    </MemoryRouter>,
  );
}

describe('renewalOpensAt', () => {
  it('is 30 days before the end date', () => {
    expect(renewalOpensAt('2027-11-29T12:00:00Z')).toBe('2027-10-30T12:00:00.000Z');
    expect(renewalOpensAt('not a date')).toBe('');
  });
});

describe('describeProgramPlan', () => {
  it('shows an active plan with its end date and when renewal opens', () => {
    expect(describeProgramPlan(active)).toEqual({
      state: 'active',
      name: 'Education',
      tone: 'success',
      pill: 'Active',
      ends: 'Free until November 29, 2027.',
      renewal: 'Renewal opens on October 30, 2027.',
      action: null,
    });
  });

  it('says renewal is open in the last 30 days', () => {
    const summary = describeProgramPlan(renewalOpen);
    expect(summary).toMatchObject({ state: 'renewal-open', name: 'Nonprofit & School', pill: 'Renew soon', action: 'Renew your plan' });
    expect(summary?.ends).toBe('Free until November 29, 2027.');
    expect(summary?.renewal).toMatch(/Renewal is open/);
  });

  it('says an Advent year cannot be renewed and moves to Free', () => {
    const summary = describeProgramPlan(advent, { lapsesToFree: true });
    expect(summary).toMatchObject({ state: 'active', name: 'Advent 2026', action: null });
    expect(summary?.renewal).toMatch(/can’t be renewed/);
    expect(summary?.renewal).toMatch(/Free plan/);
  });

  it('does not promise a move to Free when another plan continues', () => {
    const summary = describeProgramPlan(advent);
    expect(summary?.renewal).toMatch(/can’t be renewed/);
    expect(summary?.renewal).not.toMatch(/Free plan/);
  });

  it('shows when an expired plan ended', () => {
    expect(describeProgramPlan(expired)).toMatchObject({
      state: 'expired',
      name: 'Education',
      pill: 'Ended',
      ends: 'Ended on November 29, 2027.',
      action: 'Apply again',
    });
  });

  it('still describes an expired plan before the end-date SQL is applied', () => {
    const { last_closed } = expired;
    const withoutDate: ProgramStatus = { ...EMPTY, last_closed: last_closed && { ...last_closed, expires_at: undefined } };
    expect(describeProgramPlan(withoutDate)?.ends).toBe('This plan has ended.');
  });

  it('hides ended plans when asked, and declined or revoked ones always', () => {
    expect(describeProgramPlan(expired, { includeEnded: false })).toBeNull();
    expect(describeProgramPlan(EMPTY)).toBeNull();
    const declined: ProgramStatus = {
      ...EMPTY,
      last_closed: { track: 'educator', org_name: 'State', status: 'declined', decision_note: null, closed_at: '2026-12-01T00:00:00Z' },
    };
    expect(describeProgramPlan(declined)).toBeNull();
  });
});

describe('ProgramPlanPanel', () => {
  it('renders the program name, end date and renewal date', () => {
    renderPanel(active);
    expect(screen.getByText('Education plan')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Free until November 29, 2027.')).toBeInTheDocument();
    expect(screen.getByText('Renewal opens on October 30, 2027.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('links to renewal when it is open', () => {
    renderPanel(renewalOpen);
    expect(screen.getByRole('link', { name: /Renew your plan/ })).toHaveAttribute('href', '/programs');
  });

  it('renders an expired plan', () => {
    renderPanel(expired);
    expect(screen.getByText('Ended on November 29, 2027.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Apply again/ })).toHaveAttribute('href', '/programs');
  });

  it('renders nothing without a program', () => {
    const { container } = renderPanel(null);
    expect(container).toBeEmptyDOMElement();
  });
});
