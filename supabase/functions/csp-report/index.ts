import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createRequestId, getAllowedOrigins, getCorsHeaders } from '../_shared/http.ts';
import { withErrorReporting } from '../_shared/error-reporting.ts';
import { parseCspReports, readBodyLimited, toSentryBody } from './report.ts';

// Receives Content-Security-Policy-Report-Only violation reports from the
// browser (netlify.toml report-uri and Reporting-Endpoints), strips query
// strings, fragments and PII, and forwards them to Sentry's security endpoint
// for univia-web (SENTRY_CSP_REPORT_URL). Public: browsers send reports with no
// credentials, so verify_jwt is false in supabase/config.toml.
//
// Never answers 5xx: a lost CSP report is not worth an alert, and
// withErrorReporting only pages on thrown errors and 5xx responses. Forwarding
// failures are logged with console.warn (a Sentry log, not an issue).

const FORWARD_TIMEOUT_MS = 3000;

Deno.serve(withErrorReporting('csp-report', async (req: Request) => {
  const requestId = createRequestId();
  const allowedOrigins = getAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
  const headers = getCorsHeaders(req, allowedOrigins, requestId);
  const reply = (status: number) => new Response(null, { status, headers: { ...headers, 'Cache-Control': 'no-store' } });

  if (req.method === 'OPTIONS') return reply(204);
  if (req.method !== 'POST') return reply(405);

  const body = await readBodyLimited(req);
  if (body === null) return reply(413);
  const parsed = parseCspReports(req.headers.get('Content-Type'), body);
  if (!parsed.ok) return reply(parsed.status);

  const target = Deno.env.get('SENTRY_CSP_REPORT_URL')?.trim();
  if (!target || parsed.reports.length === 0) return reply(204);

  const userAgent = req.headers.get('User-Agent');
  const results = await Promise.allSettled(parsed.reports.map((report) => fetch(target, {
    method: 'POST',
    headers: { 'Content-Type': 'application/csp-report', ...(userAgent ? { 'User-Agent': userAgent } : {}) },
    body: toSentryBody(report),
    signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
  })));
  const failed = results.filter((result) => result.status === 'rejected' || !result.value.ok).length;
  if (failed) console.warn({ event: 'csp_report_forward_failed', requestId, failed, total: results.length });

  return reply(204);
}));
