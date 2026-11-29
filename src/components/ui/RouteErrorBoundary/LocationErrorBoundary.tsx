import { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { RouteErrorBoundary } from './RouteErrorBoundary';

/** RouteErrorBoundary that resets whenever the user navigates to another path. */
export function LocationErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <RouteErrorBoundary resetKey={pathname}>{children}</RouteErrorBoundary>;
}

export default LocationErrorBoundary;
