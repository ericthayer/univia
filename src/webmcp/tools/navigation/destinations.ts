import { ROUTE_PATHS } from '../../../config/navigation';

/**
 * Who may open a destination. Mirrors the route guards in `src/App.tsx`:
 * - `public`: no guard
 * - `session`: `ProtectedRoute` (any session, guest included)
 * - `registered`: `RegisteredRoute` (a non-anonymous account)
 * - `monitor`: registered plus server-confirmed Monitor access
 */
export type DestinationGate = 'public' | 'session' | 'registered' | 'monitor';

export interface DestinationInfo {
  path: string;
  title: string;
  gate: DestinationGate;
  /** What the user can do on the page, in plain words. */
  actions: readonly string[];
}

/**
 * Pages an agent may navigate to. Admin routes, auth routes other than
 * sign-in, and routes that need a token or ID are deliberately absent
 * (docs/specs/webmcp/goals/navigation.md).
 */
export const DESTINATIONS = {
  dashboard: {
    path: ROUTE_PATHS.DASHBOARD,
    title: 'Dashboard',
    gate: 'public',
    actions: ['See an overview of recent audits and letters', 'Start an audit or a letter analysis'],
  },
  audit: {
    path: ROUTE_PATHS.AUDIT,
    title: 'Site Audit',
    gate: 'session',
    actions: ['Run an accessibility audit of a website URL', 'Review past audit results'],
  },
  letters: {
    path: ROUTE_PATHS.LETTERS,
    title: 'Analyze Letter',
    gate: 'session',
    actions: ['Upload or paste an accessibility demand letter for analysis', 'Review past letter analyses'],
  },
  analyze_report: {
    path: ROUTE_PATHS.ANALYZE_REPORT,
    title: 'Analyze Report',
    gate: 'session',
    actions: ['Upload a third-party accessibility report for analysis'],
  },
  checklist: {
    path: ROUTE_PATHS.CHECKLIST,
    title: 'Checklist',
    gate: 'registered',
    actions: ['Track WCAG compliance progress', 'Mark checklist items as done'],
  },
  action_plan: {
    path: ROUTE_PATHS.ACTION_PLAN,
    title: 'Action Plan',
    gate: 'registered',
    actions: ['Review a prioritized remediation plan'],
  },
  settings: {
    path: '/settings',
    title: 'Settings',
    gate: 'registered',
    actions: ['Manage account and notification settings'],
  },
  monitor: {
    path: ROUTE_PATHS.MONITOR,
    title: 'Monitor',
    gate: 'monitor',
    actions: ['See the status of monitored sites', 'Request a new scan of a site'],
  },
  monitor_statement: {
    path: ROUTE_PATHS.MONITOR_STATEMENT,
    title: 'Accessibility Statement',
    gate: 'monitor',
    actions: ['Review and publish the accessibility statement for a monitored site'],
  },
  monitor_record: {
    path: ROUTE_PATHS.MONITOR_RECORD,
    title: 'Compliance Record',
    gate: 'monitor',
    actions: ['Review the compliance record for a monitored site'],
  },
  resources: {
    path: ROUTE_PATHS.RESOURCES,
    title: 'Resources',
    gate: 'public',
    actions: ['Browse accessibility guides and find professionals'],
  },
  help: {
    path: ROUTE_PATHS.HELP,
    title: 'Help Center',
    gate: 'public',
    actions: ['Browse help topics, featured articles and tips'],
  },
  pricing: {
    path: ROUTE_PATHS.PRICING,
    title: 'Pricing',
    gate: 'public',
    actions: ['Compare plans, including Monitor'],
  },
  programs: {
    path: ROUTE_PATHS.PROGRAMS,
    title: 'Programs',
    gate: 'public',
    actions: ['Learn about Univia programs and apply'],
  },
  sign_in: {
    path: ROUTE_PATHS.SIGN_IN,
    title: 'Sign In',
    gate: 'public',
    actions: ['Sign in to a Univia account'],
  },
} as const satisfies Record<string, DestinationInfo>;

export type Destination = keyof typeof DESTINATIONS;

export const DESTINATION_NAMES = Object.keys(DESTINATIONS) as Destination[];

export function isDestination(value: unknown): value is Destination {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(DESTINATIONS, value);
}

export interface AccessState {
  /** A session exists (guest or registered). */
  hasSession: boolean;
  isRegistered: boolean;
  /** Server-confirmed Monitor access; `false` while unknown. */
  monitorAccess: boolean;
}

/**
 * Returns why the user can't open `destination` (an actionable message for
 * the agent), or `null` when they can.
 */
export function accessError(destination: Destination, access: AccessState): string | null {
  const { gate, title } = DESTINATIONS[destination];
  switch (gate) {
    case 'public':
      return null;
    case 'session':
      return access.hasSession ? null : `${title} needs a session, which is still starting. Wait a moment and try again, or reload the page.`;
    case 'registered':
      return access.isRegistered
        ? null
        : `${title} needs a Univia account. Ask the user to sign in: navigate to sign_in, then try again.`;
    case 'monitor':
      if (!access.isRegistered) {
        return `${title} needs a Univia account with Monitor. Ask the user to sign in (navigate to sign_in), or navigate to pricing to compare plans.`;
      }
      return access.monitorAccess
        ? null
        : `Monitor isn't included in this account's plan. Navigate to pricing to compare plans. If the user just upgraded, wait a moment and try again.`;
  }
}

/** The destinations the user can open right now. */
export function availableDestinations(access: AccessState): Destination[] {
  return DESTINATION_NAMES.filter((name) => accessError(name, access) === null);
}

/** The destination whose path is exactly `pathname`, if any. */
export function destinationForPath(pathname: string): Destination | undefined {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return DESTINATION_NAMES.find((name) => DESTINATIONS[name].path === normalized);
}
