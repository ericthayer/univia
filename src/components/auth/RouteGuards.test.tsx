import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const mockUseAuth = vi.fn();

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

import { AdminRoute, GuestToolRoute, RegisteredRoute } from './RouteGuards';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

function renderGuard(element: React.ReactNode, auth: Record<string, unknown>) {
  mockUseAuth.mockReturnValue(auth);

  return render(
    <MemoryRouter initialEntries={["/protected"]}>
      <Routes>
        <Route path="/protected" element={element} />
        <Route path="/" element={<LocationProbe />} />
        <Route path="/signin" element={<LocationProbe />} />
        <Route path="/forbidden" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('GuestToolRoute', () => {
  it('does not render protected content while authentication is loading', () => {
    renderGuard(
      <GuestToolRoute>
        <p>Protected content</p>
      </GuestToolRoute>,
      { loading: true, user: null },
    );

    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('renders the tool for a visitor without a session', () => {
    renderGuard(
      <GuestToolRoute>
        <p>Protected content</p>
      </GuestToolRoute>,
      { loading: false, user: null },
    );

    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });

  it('renders content for an authenticated user', () => {
    renderGuard(
      <GuestToolRoute>
        <p>Protected content</p>
      </GuestToolRoute>,
      { loading: false, user: { id: 'user-1' } },
    );

    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });
});

describe('GuestToolRoute session changes', () => {
  function Counter() {
    const [count, setCount] = React.useState(0);
    return <button type="button" onClick={() => setCount((c) => c + 1)}>Clicked {count}</button>;
  }

  function renderTool(user: { id: string } | null) {
    mockUseAuth.mockReturnValue({ loading: false, user });
    return (
      <MemoryRouter>
        <GuestToolRoute>
          <Counter />
        </GuestToolRoute>
      </MemoryRouter>
    );
  }

  it('keeps tool state when a guest session starts and drops it when the session ends', () => {
    const view = render(renderTool(null));
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('button')).toHaveTextContent('Clicked 1');

    view.rerender(renderTool({ id: 'guest-1' }));
    expect(screen.getByRole('button')).toHaveTextContent('Clicked 1');

    view.rerender(renderTool(null));
    expect(screen.getByRole('button')).toHaveTextContent('Clicked 0');
  });
});

describe('AdminRoute', () => {
  it('waits for the profile before deciding admin access', () => {
    renderGuard(
      <AdminRoute>
        <p>Admin content</p>
      </AdminRoute>,
      { loading: false, user: { id: 'user-1' }, profileLoading: true, profile: null },
    );

    expect(screen.queryByText('Admin content')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('renders a forbidden response for a non-admin user', () => {
    renderGuard(
      <AdminRoute>
        <p>Admin content</p>
      </AdminRoute>,
      {
        loading: false,
        user: { id: 'user-1' },
        profileLoading: false,
        profile: { is_admin: false },
      },
    );

    expect(screen.queryByText('Admin content')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /access denied/i })).toBeInTheDocument();
  });

  it('renders content for an admin user', () => {
    renderGuard(
      <AdminRoute>
        <p>Admin content</p>
      </AdminRoute>,
      {
        loading: false,
        user: { id: 'admin-1' },
        profileLoading: false,
        profile: { is_admin: true },
      },
    );

    expect(screen.getByText('Admin content')).toBeInTheDocument();
  });
});

describe('RegisteredRoute', () => {
  it('redirects an anonymous user to sign-in', () => {
    renderGuard(
      <RegisteredRoute>
        <p>Registered content</p>
      </RegisteredRoute>,
      { loading: false, user: { id: 'guest-1', is_anonymous: true } },
    );

    expect(screen.queryByText('Registered content')).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/signin');
  });

  it('renders content for a registered user', () => {
    renderGuard(
      <RegisteredRoute>
        <p>Registered content</p>
      </RegisteredRoute>,
      { loading: false, user: { id: 'user-1', is_anonymous: false } },
    );

    expect(screen.getByText('Registered content')).toBeInTheDocument();
  });
});
