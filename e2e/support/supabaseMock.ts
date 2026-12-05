import type { Page, Request, Route } from '@playwright/test';
import {
  AUDIT_SESSION_ID,
  GUEST_ID,
  SUPABASE_ORIGIN,
  USER_EMAIL,
  USER_ID,
  USER_PASSWORD,
  auditResultRows,
  letterAnalysisResponse,
  letterRow,
  profileRow,
  type Row,
  type Tables,
} from './fixtures';

/**
 * In-browser stand-in for the Supabase project the app talks to in `--mode test`
 * (.env.test points it at test-project.supabase.co). It answers Auth, PostgREST,
 * RPC, Edge Function and Storage calls from in-memory tables, so the smoke suite
 * needs no network and no secrets. Unknown tables, RPCs, functions and auth
 * endpoints get a 404 and are recorded in `unhandled`, which fails the test.
 */

type Json = Row | Row[] | string | number | boolean | null;
type RpcHandler = (args: Row, mock: SupabaseMock) => Json;
type FunctionHandler = (body: Row, mock: SupabaseMock) => { status: number; body: Json };

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  'access-control-expose-headers': 'content-range, x-request-id',
};

/**
 * Tables the app reads or writes. Unknown names are reported as unhandled
 * rather than answered with an empty list. Add a table here when the app gains one.
 */
const KNOWN_TABLES = new Set([
  'accessibility_audits',
  'demand_letters',
  'issue_events',
  'issues',
  'notification_settings',
  'pinned_audits',
  'professional_resources',
  'remediation_records',
  'scan_page_results',
  'scan_runs',
  'site_pages',
  'sites',
  'subscriptions',
  'user_profiles',
  'violations',
]);

/** Query params PostgREST uses for shaping, not filtering. */
const NON_FILTER_PARAMS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function base64Url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function fakeJwt(sub: string, isAnonymous: boolean): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url({ sub, exp, role: 'authenticated', aud: 'authenticated', is_anonymous: isAnonymous })}.e2e`;
}

function authUser(isAnonymous: boolean): Row {
  return {
    id: isAnonymous ? GUEST_ID : USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: isAnonymous ? '' : USER_EMAIL,
    is_anonymous: isAnonymous,
    app_metadata: isAnonymous ? {} : { provider: 'email', providers: ['email'] },
    user_metadata: isAnonymous ? {} : { full_name: 'E2E Tester' },
    identities: [],
    created_at: '2026-12-01T12:00:00.000Z',
    updated_at: '2026-12-01T12:00:00.000Z',
  };
}

function session(isAnonymous: boolean): Row {
  const user = authUser(isAnonymous);
  return {
    access_token: fakeJwt(String(user.id), isAnonymous),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: isAnonymous ? 'e2e-guest-refresh' : 'e2e-user-refresh',
    user,
  };
}

/** Applies the PostgREST filters the app uses (eq, neq, in, is). Others pass through. */
function matchesFilters(row: Row, params: URLSearchParams): boolean {
  for (const [column, raw] of params) {
    if (NON_FILTER_PARAMS.has(column) || !(column in row)) continue;
    const value = row[column];
    if (raw.startsWith('eq.') && String(value) !== raw.slice(3)) return false;
    if (raw.startsWith('neq.') && String(value) === raw.slice(4)) return false;
    if (raw.startsWith('is.null') && value != null) return false;
    if (raw.startsWith('in.(')) {
      const options = raw.slice(4, -1).split(',').map((option) => option.replace(/^"|"$/g, ''));
      if (!options.includes(String(value))) return false;
    }
  }
  return true;
}

export interface MockCall {
  method: string;
  path: string;
  body: Row | null;
}

export class SupabaseMock {
  readonly tables: Tables = { user_profiles: [profileRow()] };
  readonly calls: MockCall[] = [];
  readonly unhandled: string[] = [];
  private readonly rpcs = new Map<string, RpcHandler>();
  private readonly functions = new Map<string, FunctionHandler>();

  constructor() {
    this.onRpc('my_monitor_access', () => false);
    this.onRpc('my_monitor_site_limit', () => 1);
    this.onRpc('my_audit_usage', () => ({ used: 0, limit: null }));
    this.onRpc('my_program_status', () => ({}));

    this.onFunction('run-lighthouse-audit', () => {
      this.seed(auditResultRows());
      return {
        status: 200,
        body: {
          success: true,
          session_id: AUDIT_SESSION_ID,
          mobile: { status: 'completed', audit_id: '11000000-0000-4000-8000-000000000001', device_type: 'mobile' },
          desktop: { status: 'completed', audit_id: '11000000-0000-4000-8000-000000000002', device_type: 'desktop' },
        },
      };
    });

    this.onFunction('analyze-document', () => {
      this.seed({ demand_letters: [letterRow()] });
      return { status: 200, body: letterAnalysisResponse() };
    });
  }

  /** Appends rows to tables, creating them as needed. */
  seed(tables: Tables): this {
    for (const [name, rows] of Object.entries(tables)) {
      this.tables[name] = [...(this.tables[name] ?? []), ...rows];
    }
    return this;
  }

  onRpc(name: string, handler: RpcHandler): this {
    this.rpcs.set(name, handler);
    return this;
  }

  onFunction(name: string, handler: FunctionHandler): this {
    this.functions.set(name, handler);
    return this;
  }

  callsTo(pathPrefix: string): MockCall[] {
    return this.calls.filter((call) => call.path.startsWith(pathPrefix));
  }

  async install(page: Page): Promise<void> {
    await page.route(`${SUPABASE_ORIGIN}/**`, (route) => this.handle(route));
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();

    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS_HEADERS });
      return;
    }

    const body = parseBody(request);
    this.calls.push({ method, path: url.pathname, body });

    const result = this.dispatch(method, url, request, body);
    if (!result) {
      this.unhandled.push(`${method} ${url.pathname}${url.search}`);
      await route.fulfill({ status: 404, headers: CORS_HEADERS, json: { message: 'Not mocked in e2e/support/supabaseMock.ts' } });
      return;
    }
    if (result.body === undefined) {
      await route.fulfill({ status: result.status, headers: CORS_HEADERS });
      return;
    }
    await route.fulfill({ status: result.status, headers: CORS_HEADERS, json: result.body });
  }

  private dispatch(method: string, url: URL, request: Request, body: Row | null): { status: number; body?: Json } | null {
    const path = url.pathname;

    if (path.startsWith('/auth/v1/')) return this.auth(method, path.slice('/auth/v1/'.length), url, body);

    if (path.startsWith('/rest/v1/rpc/')) {
      const handler = this.rpcs.get(path.slice('/rest/v1/rpc/'.length));
      return handler ? { status: 200, body: handler(body ?? {}, this) } : null;
    }

    if (path.startsWith('/rest/v1/')) return this.rest(method, path.slice('/rest/v1/'.length), url, request);

    if (path.startsWith('/functions/v1/')) {
      const handler = this.functions.get(path.slice('/functions/v1/'.length));
      return handler ? handler(body ?? {}, this) : null;
    }

    if (path.startsWith('/storage/v1/object/')) return { status: 200, body: { Key: path, Id: 'e2e' } };

    return null;
  }

  private auth(method: string, endpoint: string, url: URL, body: Row | null): { status: number; body?: Json } | null {
    if (endpoint === 'signup' && method === 'POST') return { status: 200, body: session(true) };

    if (endpoint === 'token' && url.searchParams.get('grant_type') === 'password') {
      if (body?.email === USER_EMAIL && body?.password === USER_PASSWORD) return { status: 200, body: session(false) };
      return { status: 400, body: { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' } };
    }

    if (endpoint === 'token' && url.searchParams.get('grant_type') === 'refresh_token') {
      return { status: 200, body: session(body?.refresh_token === 'e2e-guest-refresh') };
    }

    if (endpoint === 'user' && method === 'GET') return { status: 200, body: authUser(false) };
    if (endpoint === 'logout') return { status: 204 };
    return null;
  }

  private rest(method: string, table: string, url: URL, request: Request): { status: number; body?: Json } | null {
    // Only tables the app is known to use; a typo or new table is reported as unhandled.
    if (!KNOWN_TABLES.has(table)) return null;
    const rows = (this.tables[table] ?? []).filter((row) => matchesFilters(row, url.searchParams));

    if (method !== 'GET' && method !== 'HEAD') {
      // Writes succeed; specs that care assert on `calls`.
      return request.headers()['prefer']?.includes('return=representation') ? { status: 201, body: rows } : { status: 204 };
    }

    const limit = Number(url.searchParams.get('limit') ?? Number.NaN);
    const limited = Number.isFinite(limit) ? rows.slice(0, limit) : rows;

    // .single() asks for one object; .maybeSingle() reads the array client-side.
    if (request.headers()['accept']?.includes('application/vnd.pgrst.object+json')) {
      return limited.length === 1
        ? { status: 200, body: limited[0] }
        : { status: 406, body: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } };
    }
    return { status: 200, body: limited };
  }
}

function parseBody(request: Request): Row | null {
  const raw = request.postData();
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Row) : null;
  } catch {
    return null;
  }
}
