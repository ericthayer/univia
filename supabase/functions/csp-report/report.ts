import { scrubText, scrubUrl } from '../_shared/pii-scrub.ts';

/**
 * CSP violation report parsing and scrubbing for the csp-report function.
 *
 * Browsers put the full document URL (query string included) in every report,
 * so a violation on /unsubscribe?token=... would hand the token to whoever
 * receives the report. Everything is rebuilt from an allowlist of fields, URL
 * fields lose their query string and fragment, and free text goes through the
 * shared PII scrubber before anything is forwarded to Sentry.
 */

/** Largest body accepted. A single report is well under 4 KB. */
export const MAX_BODY_BYTES = 16 * 1024;

/** Most reports forwarded from one Reporting API batch. */
export const MAX_REPORTS_PER_REQUEST = 10;

const MAX_FIELD_LENGTH = 1000;

/** The legacy `report-uri` body shape, which Sentry's security endpoint accepts. */
export interface LegacyCspReport {
  'document-uri'?: string;
  referrer?: string;
  'blocked-uri'?: string;
  'violated-directive'?: string;
  'effective-directive'?: string;
  'original-policy'?: string;
  disposition?: string;
  'source-file'?: string;
  'script-sample'?: string;
  'status-code'?: number;
  'line-number'?: number;
  'column-number'?: number;
}

export type ParseResult =
  | { ok: true; reports: LegacyCspReport[] }
  | { ok: false; status: 400 | 413; reason: string };

type Kind = 'url' | 'text' | 'policy' | 'number';

/** Output field, its kind, and the input names it can come from (legacy first, then Reporting API). */
const FIELDS: ReadonlyArray<[keyof LegacyCspReport, Kind, readonly string[]]> = [
  ['document-uri', 'url', ['document-uri', 'documentURL']],
  ['referrer', 'url', ['referrer']],
  ['blocked-uri', 'url', ['blocked-uri', 'blockedURL']],
  ['source-file', 'url', ['source-file', 'sourceFile']],
  ['violated-directive', 'text', ['violated-directive', 'effectiveDirective']],
  ['effective-directive', 'text', ['effective-directive', 'effectiveDirective']],
  ['disposition', 'text', ['disposition']],
  ['script-sample', 'text', ['script-sample', 'sample']],
  ['original-policy', 'policy', ['original-policy', 'originalPolicy']],
  ['status-code', 'number', ['status-code', 'statusCode']],
  ['line-number', 'number', ['line-number', 'lineNumber']],
  ['column-number', 'number', ['column-number', 'columnNumber']],
];

/** Keywords browsers use instead of a URL in blocked-uri. */
const BLOCKED_KEYWORDS = new Set(['inline', 'eval', 'self', 'wasm-eval', 'trusted-types-policy', 'trusted-types-sink']);

/** Strips query string and fragment; data:, blob: and similar keep only their scheme. */
export function scrubReportUrl(value: string): string {
  const trimmed = value.trim().slice(0, MAX_FIELD_LENGTH);
  if (!trimmed || BLOCKED_KEYWORDS.has(trimmed)) return trimmed;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed);
  if (scheme && !/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return scheme[1].toLowerCase();
  return scrubUrl(trimmed);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Rebuilds one report from the allowlisted fields, scrubbed. Returns null if nothing usable is left. */
export function scrubCspReport(raw: Record<string, unknown>): LegacyCspReport | null {
  const out: Record<string, string | number> = {};
  for (const [field, kind, sources] of FIELDS) {
    const value = sources.map((name) => raw[name]).find((item) => item !== undefined && item !== null);
    if (kind === 'number') {
      const number = typeof value === 'string' ? Number(value) : value;
      if (typeof number === 'number' && Number.isFinite(number)) out[field] = Math.trunc(number);
      continue;
    }
    if (typeof value !== 'string') continue;
    if (kind === 'url') out[field] = scrubReportUrl(value);
    else if (kind === 'policy') out[field] = value.slice(0, 4 * MAX_FIELD_LENGTH);
    else out[field] = scrubText(value.slice(0, MAX_FIELD_LENGTH));
  }
  return Object.keys(out).length ? (out as LegacyCspReport) : null;
}

function mediaType(contentType: string | null): string {
  return (contentType ?? '').split(';')[0].trim().toLowerCase();
}

/**
 * Parses a request body as either a legacy `application/csp-report` report or
 * a Reporting API `application/reports+json` batch (only `csp-violation`
 * entries are kept). `application/json` is read as the legacy shape, which
 * some older browsers send.
 */
export function parseCspReports(contentType: string | null, body: string): ParseResult {
  if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) {
    return { ok: false, status: 413, reason: 'too_large' };
  }
  const type = mediaType(contentType);
  if (type !== 'application/csp-report' && type !== 'application/json' && type !== 'application/reports+json') {
    return { ok: false, status: 400, reason: 'unsupported_content_type' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { ok: false, status: 400, reason: 'invalid_json' };
  }

  const reports: LegacyCspReport[] = [];
  if (type === 'application/reports+json') {
    if (!Array.isArray(parsed)) return { ok: false, status: 400, reason: 'invalid_shape' };
    for (const entry of parsed.slice(0, MAX_REPORTS_PER_REQUEST)) {
      if (!isRecord(entry) || entry.type !== 'csp-violation' || !isRecord(entry.body)) continue;
      const report = scrubCspReport(entry.body);
      if (report) reports.push(report);
    }
  } else {
    const inner = isRecord(parsed) ? parsed['csp-report'] : undefined;
    if (!isRecord(inner)) return { ok: false, status: 400, reason: 'invalid_shape' };
    const report = scrubCspReport(inner);
    if (report) reports.push(report);
  }
  return { ok: true, reports };
}

/**
 * Reads the body as text, giving up once it passes `limit` bytes so an
 * oversized upload is never buffered whole. Returns null when over the limit.
 */
export async function readBodyLimited(req: Request, limit: number = MAX_BODY_BYTES): Promise<string | null> {
  const declared = Number(req.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > limit) return null;
  if (!req.body) return '';

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** The legacy body forwarded to Sentry for one report. */
export function toSentryBody(report: LegacyCspReport): string {
  return JSON.stringify({ 'csp-report': report });
}
