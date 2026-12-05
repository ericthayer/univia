/**
 * PII scrubbing for error reports (Sentry). Shared by the browser app and the
 * Edge Functions so both sides apply the same rules. Keep this file free of
 * imports: Deno and Vite both load it as-is.
 *
 * Users upload legal demand letters, so anything that could carry letter text,
 * names, emails or access tokens is removed before an event leaves the runtime.
 */

export const FILTERED = '[Filtered]';

/** Longest string kept in a report. Letter text is never short. */
export const MAX_STRING_LENGTH = 500;

const MAX_DEPTH = 6;

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const SECRET_KEY_PATTERN = /\b(?:sk|rk|pk|whsec|sb_secret|sb_publishable)_[A-Za-z0-9_]{8,}\b/g;
const PHONE_PATTERN = /(?<![\w.-])(?:\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?![\w.-])/g;
const LONG_TOKEN_PATTERN = /\b[A-Za-z0-9_-]{32,}\b/g;
const QUERY_SECRET_PATTERN =
  /([?&#](?:token|access_token|refresh_token|code|key|apikey|email|t)=)[^&#\s]*/gi;
const URL_PATTERN = /\bhttps?:\/\/[^\s"'<>)]+/gi;
const FILE_NAME_PATTERN = /[^\s/\\"'<>=:]+\.(?:pdf|docx?|rtf|odt|txt|png|jpe?g|heic|tiff?)\b/gi;
// Supabase Storage paths: keep the bucket, drop the object path (it holds user ids and uploaded file names).
const STORAGE_OBJECT_PATH =
  /(\/storage\/v1\/object\/(?:upload\/)?(?:sign\/|public\/|authenticated\/|info\/)?[^/]+)\/.+$/;
// CSS attribute selectors in UI breadcrumbs, e.g. [aria-label="View Jane Doe letter.pdf"].
const ATTRIBUTE_SELECTOR_PATTERN = /\[([\w:-]+)(?:[~|^$*]?=(?:"[^"]*"|'[^']*'|[^\]]*))?\]/g;
const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_SEGMENT = /^[A-Za-z0-9_-]{20,}$/;

/**
 * Sentry SDK v11 `dataCollection` option, locked down. The SDK defaults collect
 * user info, cookies, headers, query params and bodies; we collect none of it
 * apart from the User-Agent (browser/OS grouping).
 */
export const STRICT_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: ['User-Agent'] }, response: false },
  httpBodies: [] as never[],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
};

/** Object keys whose values are dropped wholesale, whatever they hold. */
const SENSITIVE_KEY =
  /^(?:e-?mail|.*_email|password|passwd|.*token|.*secret|authorization|cookie|set-cookie|api_?key|apikey|full_?name|first_?name|last_?name|phone|address|content|body|text|document|letter|.*_text|file_?name|data_url|base64)$/i;

const SENSITIVE_KEY_NAMES =
  'e-?mail|\\w*_email|password|passwd|\\w*token|\\w*secret|authorization|cookie|api_?key|apikey|full_?name|first_?name|last_?name|phone|address|content|body|text|document|letter|\\w*_text|file_?name|data_url|base64';
// `key: value` / `"key":"value"` pairs inside serialized objects (console logs format objects into text).
const KEY_VALUE_PATTERN = new RegExp(
  `(["']?)\\b(${SENSITIVE_KEY_NAMES})\\1(\\s*[:=]\\s*)("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\\[[^\\]]*\\]|[^,}\\]\\s]+)`,
  'gi',
);

/** Replaces emails, tokens, keys and phone numbers inside free text, then truncates it. */
export function scrubText(value: string): string {
  const scrubbed = value
    .replace(URL_PATTERN, (url) => scrubUrl(url))
    .replace(KEY_VALUE_PATTERN, `$1$2$1$3"${FILTERED}"`)
    .replace(JWT_PATTERN, '[token]')
    .replace(BEARER_PATTERN, 'Bearer [token]')
    .replace(SECRET_KEY_PATTERN, '[key]')
    .replace(EMAIL_PATTERN, '[email]')
    .replace(QUERY_SECRET_PATTERN, '$1[token]')
    .replace(PHONE_PATTERN, '[phone]')
    .replace(FILE_NAME_PATTERN, '[file]')
    // 32-char lowercase hex is a Sentry trace/event id; keep it so events link to traces.
    .replace(LONG_TOKEN_PATTERN, (match) => (/^[0-9a-f]{32}$/.test(match) ? match : '[token]'));

  return scrubbed.length > MAX_STRING_LENGTH
    ? `${scrubbed.slice(0, MAX_STRING_LENGTH)}… [truncated]`
    : scrubbed;
}

/**
 * Drops the query string and fragment (share, unsubscribe and auth tokens
 * travel there) and replaces id-like path segments with `:id`.
 */
export function scrubUrl(value: string): string {
  const cut = value.search(/[?#]/);
  const base = cut === -1 ? value : value.slice(0, cut);
  const originMatch = base.match(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i);
  const origin = originMatch ? originMatch[0] : '';
  const path = base.slice(origin.length).replace(STORAGE_OBJECT_PATH, '$1/:path');

  const scrubbedPath = path
    .split('/')
    .map((segment) => (UUID_SEGMENT.test(segment) || TOKEN_SEGMENT.test(segment) ? ':id' : segment))
    .join('/');

  return `${origin}${scrubbedPath}`;
}

/** Deep-scrubs any JSON-like value: drops sensitive keys, scrubs strings, caps depth. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return scrubText(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return FILTERED;

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => scrubValue(item, depth + 1));
  }

  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    result[key] = SENSITIVE_KEY.test(key) ? FILTERED : scrubValue(item, depth + 1);
  }
  return result;
}

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key);
}

/** Minimal structural view of a Sentry error/transaction event; avoids a type import from either SDK. */
export interface ScrubbableEvent {
  message?: string;
  transaction?: string;
  user?: { id?: string | number } & Record<string, unknown>;
  request?: { url?: string; headers?: Record<string, string>; [key: string]: unknown };
  exception?: { values?: Array<{ value?: string; [key: string]: unknown }> };
  logentry?: { message?: string; formatted?: string; params?: unknown[] };
  breadcrumbs?: ScrubbableBreadcrumb[];
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  spans?: Array<{ description?: string; data?: Record<string, unknown>; [key: string]: unknown }>;
  server_name?: string;
  [key: string]: unknown;
}

export interface ScrubbableBreadcrumb {
  message?: string;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ScrubbableLog {
  message: unknown;
  attributes?: Record<string, unknown>;
  [key: string]: unknown;
}

const URL_DATA_KEYS = new Set(['url', 'from', 'to', 'http.url', 'url.full', 'url.path', 'http.target']);
const DROPPED_DATA_KEYS = new Set(['http.query', 'http.fragment', 'url.query', 'url.fragment']);

function scrubData(data: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(data)) {
    if (DROPPED_DATA_KEYS.has(key)) continue;
    if (URL_DATA_KEYS.has(key) && typeof item === 'string') {
      result[key] = scrubUrl(item);
    } else {
      result[key] = SENSITIVE_KEY.test(key) ? FILTERED : scrubValue(item, 1);
    }
  }
  return result;
}

export function scrubBreadcrumb<T extends ScrubbableBreadcrumb>(breadcrumb: T): T {
  const next = { ...breadcrumb };
  if (typeof next.message === 'string') {
    // UI breadcrumbs describe the element as a selector; attribute values (aria-label, title, alt)
    // can carry user data such as uploaded file names, so keep only the attribute names.
    const isUi = typeof next.category === 'string' && next.category.startsWith('ui.');
    next.message = scrubText(isUi ? next.message.replace(ATTRIBUTE_SELECTOR_PATTERN, '[$1]') : next.message);
  }
  if (next.data) {
    // Console breadcrumbs carry the raw console arguments; their text is already in `message`.
    const rest = { ...next.data };
    delete rest.arguments;
    next.data = scrubData(rest);
  }
  return next;
}

/** Like scrubValue, but keeps generated request ids so they still match X-Request-ID and function logs. */
function scrubTags(tags: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(tags)) {
    result[key] = key === 'request_id' && typeof value === 'string' && REQUEST_ID_PATTERN.test(value)
      ? value
      : scrubValue(value, 1);
  }
  return result;
}

/** Scrubs an error or transaction event in place-safe fashion and returns the copy. */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  const next: T = { ...event };

  if (typeof next.message === 'string') next.message = scrubText(next.message);
  if (typeof next.transaction === 'string') next.transaction = scrubUrl(next.transaction);
  delete next.server_name;

  if (next.user) {
    next.user = next.user.id !== undefined ? { id: next.user.id } : {};
  }

  if (next.request) {
    const { url, headers } = next.request;
    next.request = {
      ...(typeof url === 'string' ? { url: scrubUrl(url) } : {}),
      ...(headers?.['User-Agent'] ? { headers: { 'User-Agent': headers['User-Agent'] } } : {}),
    };
  }

  if (next.exception?.values) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map((item) => ({
        ...item,
        ...(typeof item.value === 'string' ? { value: scrubText(item.value) } : {}),
      })),
    };
  }

  if (next.logentry) {
    next.logentry = {
      ...(next.logentry.message ? { message: scrubText(next.logentry.message) } : {}),
      ...(next.logentry.formatted ? { formatted: scrubText(next.logentry.formatted) } : {}),
    };
  }

  if (next.breadcrumbs) next.breadcrumbs = next.breadcrumbs.map(scrubBreadcrumb);
  if (next.extra) next.extra = scrubValue(next.extra) as Record<string, unknown>;
  if (next.contexts) next.contexts = scrubValue(next.contexts) as Record<string, unknown>;
  if (next.tags) next.tags = scrubTags(next.tags);

  if (next.spans) {
    next.spans = next.spans.map((span) => ({
      ...span,
      ...(typeof span.description === 'string' ? { description: scrubText(span.description) } : {}),
      ...(span.data ? { data: scrubData(span.data) } : {}),
    }));
  }

  return next;
}

/** Streamed span (SDK v11 default `traceLifecycle: 'stream'`). */
export interface ScrubbableSpan {
  name: string;
  attributes?: Record<string, unknown>;
  [key: string]: unknown;
}

export function scrubSpan<T extends ScrubbableSpan>(span: T): T {
  const next = { ...span, name: scrubText(span.name) };
  if (next.attributes) next.attributes = scrubData(next.attributes);
  return next;
}

export function scrubLog<T extends ScrubbableLog>(log: T): T {
  const next = { ...log };
  if (typeof next.message === 'string') next.message = scrubText(next.message);
  if (next.attributes) next.attributes = scrubData(next.attributes);
  return next;
}
