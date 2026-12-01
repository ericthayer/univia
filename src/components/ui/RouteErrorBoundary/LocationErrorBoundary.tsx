import { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { RouteErrorBoundary } from './RouteErrorBoundary';

/**
 * RouteErrorBoundary that resets on every navigation. Keyed on `location.key`,
 * not the pathname, because query- and hash-only changes select different
 * content (Monitor `?site=`, SharedLetter `#token`).
 */
export function LocationErrorBoundary({ children }: { children: ReactNode }) {
  const { key } = useLocation();
  return <RouteErrorBoundary resetKey={key}>{children}</RouteErrorBoundary>;
}

export default LocationErrorBoundary;
