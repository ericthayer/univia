import { Component, ErrorInfo, ReactNode } from 'react';
import { RouteErrorFallback } from './RouteErrorFallback';
import { reportError } from '../../../services/errorReporting/errorReporting';

export interface RouteErrorBoundaryProps {
  children: ReactNode;
  /** When this changes (e.g. the pathname), a caught error is cleared so navigation recovers. */
  resetKey?: string;
}

interface RouteErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches render and lazy-load errors below it and shows RouteErrorFallback
 * instead of a blank page. React only supports error boundaries as class
 * components, hence the one class in the codebase.
 */
export class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): RouteErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Route error', error, info.componentStack);
    reportError(error, {
      tags: { boundary: 'route' },
      componentStack: info.componentStack ?? undefined,
    });
  }

  componentDidUpdate(prevProps: RouteErrorBoundaryProps): void {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  private retry = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    if (this.state.error) {
      return <RouteErrorFallback error={this.state.error} onRetry={this.retry} />;
    }
    return this.props.children;
  }
}

export default RouteErrorBoundary;
