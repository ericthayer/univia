export interface MenuItem {
  id: string;
  text: string;
  icon: string;
  path: string;
  ariaLabel: string;
  showInHeader?: boolean;
  showInSidebar?: boolean;
  badge?: string;
  disabled?: boolean;
}

export const MENU_ITEMS: MenuItem[] = [
  {
    id: 'dashboard',
    text: 'Dashboard',
    icon: 'home',
    path: '/',
    ariaLabel: 'Go to Dashboard',
    showInHeader: true,
    showInSidebar: true,
  },
  {
    id: 'audit',
    text: 'Site Audit',
    icon: 'search',
    path: '/audit',
    ariaLabel: 'Run accessibility audit',
    showInHeader: true,
    showInSidebar: true,
  },
  {
    id: 'analyze-report',
    text: 'Analyze Report',
    icon: 'analytics',
    path: '/analyze-report',
    ariaLabel: 'Analyze audit reports',
    showInHeader: false,
    showInSidebar: false,
  },
  {
    id: 'letters',
    text: 'Analyze Letter',
    icon: 'help',
    path: '/letters',
    ariaLabel: 'Analyze demand letters',
    showInHeader: true,
    showInSidebar: true,
  },
  {
    id: 'checklist',
    text: 'Checklist',
    icon: 'checklist',
    path: '/checklist',
    ariaLabel: 'WCAG compliance checklist',
    showInHeader: false,
    showInSidebar: false,
  },
  {
    id: 'action-plan',
    text: 'Action Plan',
    icon: 'assignment',
    path: '/action-plan',
    ariaLabel: 'Create remediation action plan',
    showInHeader: false,
    showInSidebar: false,
  },
  {
    id: 'resources',
    text: 'Resources',
    icon: 'link',
    path: '/resources',
    ariaLabel: 'View accessibility resources',
    showInHeader: false,
    showInSidebar: false,
  },
  {
    id: 'help',
    text: 'Help Center',
    icon: 'volunteer_activism',
    path: '/help',
    ariaLabel: 'Get help and support',
    showInHeader: false,
    showInSidebar: false,
  },
  {
    id: 'streaming-demo',
    text: 'AI Stream',
    icon: 'bolt',
    path: '/admin/streaming-demo',
    ariaLabel: 'Gemini Streaming Demo',
    showInHeader: false,
    showInSidebar: false,
  },
];

export const ROUTE_PATHS = {
  DASHBOARD: '/',
  AUDIT: '/audit',
  AUDIT_RESULTS: '/audit/:id',
  LETTERS: '/letters',
  CHECKLIST: '/checklist',
  ACTION_PLAN: '/action-plan',
  MONITOR: '/monitor',
  MONITOR_STATEMENT: '/monitor/statement',
  MONITOR_RECORD: '/monitor/record',
  VERIFY_RECORD: '/verify/record/:id',
  RESOURCES: '/resources',
  HELP: '/help',
  ANALYZE_REPORT: '/analyze-report',
  SHARED_LETTER: '/shared/letter',
  UNSUBSCRIBE: '/unsubscribe',
  PROGRAMS: '/programs',
  PROGRAMS_VERIFY: '/programs/verify',
  ADMIN_PROGRAMS: '/admin/programs',
  STREAMING_DEMO: '/admin/streaming-demo',
  PRICING: '/pricing',
  SIGN_IN: '/signin',
  SIGN_UP: '/signup',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
  AUTH_CALLBACK: '/auth/callback',
} as const;

/** Items only signed-out visitors get; hide them until auth resolves so signed-in users never see them flash. */
export const SIGNED_OUT_ONLY_ITEM_IDS: ReadonlySet<string> = new Set(['pricing', 'sign-in']);

/** Signed-out header entry; signed-in users reach Pricing from the account menu. */
const PRICING_MENU_ITEM: MenuItem = {
  id: 'pricing',
  text: 'Pricing',
  icon: 'workspace_premium',
  path: ROUTE_PATHS.PRICING,
  ariaLabel: 'View plans and pricing',
  showInHeader: true,
};

/** Signed-out header entry; signed-in users get the account menu instead. */
const SIGN_IN_MENU_ITEM: MenuItem = {
  id: 'sign-in',
  text: 'Sign In',
  icon: 'login',
  path: ROUTE_PATHS.SIGN_IN,
  ariaLabel: 'Sign in to your account',
  showInHeader: true,
};

export function getHeaderMenuItems(isAuthenticated: boolean = false): MenuItem[] {
  const items = MENU_ITEMS.filter(item => item.showInHeader).map(item => {
    if (item.id === 'dashboard') {
      return {
        ...item,
        text: isAuthenticated ? 'Dashboard' : 'Home',
        icon: isAuthenticated ? 'space_dashboard' : 'home',
        ariaLabel: isAuthenticated ? 'Go to Dashboard' : 'Go to Home',
      };
    }
    return item;
  });
  return isAuthenticated ? items : [...items, PRICING_MENU_ITEM, SIGN_IN_MENU_ITEM];
}

/** Mirrors the header: signed-out users get Pricing and Sign In as nav items, no Register. */
export function getSidebarMenuItems(isAuthenticated: boolean = false): MenuItem[] {
  const items = MENU_ITEMS.filter(item => item.showInSidebar).map(item => {
    if (item.id === 'dashboard') {
      return {
        ...item,
        text: isAuthenticated ? 'Dashboard' : 'Home',
        icon: isAuthenticated ? 'space_dashboard' : 'home',
        ariaLabel: isAuthenticated ? 'Go to Dashboard' : 'Go to Home',
      };
    }
    return item;
  });
  return isAuthenticated ? items : [...items, PRICING_MENU_ITEM, SIGN_IN_MENU_ITEM];
}

export function getMenuItemByPath(path: string): MenuItem | undefined {
  return MENU_ITEMS.find(item => item.path === path);
}
