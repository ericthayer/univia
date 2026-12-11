# Error reporting (Sentry)

## Intent

Catch production errors in the web app and Edge Functions before paying users report them, without sending personal data. Users upload legal demand letters, so letter text, names, emails and access tokens must never leave the runtime.

## Sentry projects

| Project | Org | Runtime | DSN lives in |
|---|---|---|---|
| `univia-web` | `hogback-provisions-llc` | Browser (React/Vite on Netlify) | Netlify env var `VITE_SENTRY_DSN` |
| `univia-edge` | `hogback-provisions-llc` | Supabase Edge Functions (Deno) | Supabase function secret `SENTRY_DSN` |

A DSN is a public client key (it ships in the browser bundle). It is not a secret, but keep it out of the repo so forks and local builds stay silent.

## Browser

**Signals:** errors, tracing (page loads, navigations, fetch/XHR spans, web vitals), logs (`console.warn` and `console.error`). Session Replay is deliberately off: it records the screen, which would include letter text.

**Loading:** `src/main.tsx` calls `initErrorReporting()` from `src/services/errorReporting/errorReporting.ts`. That module has no Sentry import. It dynamic-imports `sentryClient.ts` (its own chunk, about 63 KB gzipped) 8 seconds after `load`, in an idle callback, or as soon as the first error is queued, whichever comes first. Evaluating the chunk is a 150 to 190 ms main-thread task; Lighthouse on the first preview showed it inside the page-load window (+100 to 150 ms TBT), hence the delay. The entry bundle grows by under 1 KB. Errors raised before the chunk loads (window `error`, `unhandledrejection`, `reportError()`) are queued (max 20) and sent once it loads. If an ad blocker blocks the chunk, reporting turns itself off quietly.

**Enabled when:** a production build (`import.meta.env.PROD`) and `VITE_SENTRY_DSN` is set. Local dev and tests never report.

**Environment and release:** `environment` is Netlify's build-time `CONTEXT` (`production`, `deploy-preview`, `branch-deploy`), passed in as `VITE_DEPLOY_CONTEXT` by `vite.config.ts`. `release` is `univia@<tag version>`, matching the footer version.

**Sampling:** traces 20% in production, 100% in previews. Errors and logs are not sampled.

**Trace propagation:** off (`tracePropagationTargets: []`). The Edge Functions' CORS allow-list doesn't include `sentry-trace`/`baggage`, so adding them would break preflights. Browser fetch spans still time every Supabase and Edge Function call.

**Integration points:**

- `RouteErrorBoundary.componentDidCatch` reports render and lazy-load errors with the component stack.
- `AuthContext` sets the Sentry user to the Supabase user id only (no email, no name).
- `reportError(error, { tags, extra })` is available for handled errors in services.

## Edge Functions

`supabase/functions/_shared/error-reporting.ts` wraps every `Deno.serve` handler with `withErrorReporting('<function>', handler)`:

- A thrown error is captured with its stack, then rethrown (runtime behavior unchanged).
- Any 5xx response is captured as `<function> responded <status>`, grouped per function and status, tagged with `request_id` (matches `X-Request-ID` and the function logs).
- `reportEdgeError()` in the top-level catch of `analyze-document` and `run-lighthouse-audit` sends the real exception and suppresses the duplicate 5xx message. `analyze-document` uses `withholdMessage: true`: only the error type and stack frames are sent, because parse errors can quote model output about a letter.
- `console.warn`/`console.error` become Sentry logs. These are already structured, PII-free events.
- Default integrations are off and context goes through `withScope`, because the Deno SDK has no per-request scope isolation under `Deno.serve` (Supabase guidance). Flushing uses `EdgeRuntime.waitUntil`, so responses aren't delayed.
- Off unless the `SENTRY_DSN` secret is set. Edge tracing is not enabled (no request isolation; browser spans cover latency).

## CSP violation reports

The `Content-Security-Policy-Report-Only` header in `netlify.toml` sends `report-uri` and `Reporting-Endpoints`/`Report-To` reports to the `csp-report` Edge Function (`supabase/functions/csp-report`, `verify_jwt = false`), not straight to Sentry. Browsers send these reports themselves, outside the SDK, and every report carries the full page URL with its query string, so a violation on `/unsubscribe?token=...` or `/auth/callback?code=...` would otherwise hand a usable token to Sentry.

- Accepts `POST` with `application/csp-report` (legacy `{"csp-report":{...}}`; `application/json` is read the same way) or `application/reports+json` (Reporting API batch; only `csp-violation` entries, at most 10). Bodies over 16 KB get 413; other content types, bad JSON or the wrong shape get 400; everything else gets 204.
- Each report is rebuilt from an allowlist of fields. `document-uri`/`documentURL`, `referrer`, `blocked-uri`/`blockedURL` and `source-file`/`sourceFile` go through `scrubUrl` (query string and fragment dropped, id-like path segments become `:id`); `data:` and `blob:` URLs keep only the scheme. Directives, `disposition` and `script-sample` go through `scrubText`. `original-policy` is kept (it is our own policy). The Reporting API's top-level `url` and anything unknown are dropped.
- Each report is forwarded in the legacy format to Sentry's security endpoint for `univia-web`, read from the Edge secret `SENTRY_CSP_REPORT_URL`, with the browser's `User-Agent`. No secret, no forwarding (still 204).
- Wrapped in `withErrorReporting`, but the handler never answers 5xx, so a lost report raises no issue. A failed forward is a `console.warn` (a Sentry log in `univia-edge`, not an issue). There is no loop: the function's own errors go to `univia-edge` through the SDK, not through CSP.
- `application/reports+json` is not a CORS-safelisted type, so Chrome preflights it; `OPTIONS` answers from `_shared/http.ts`, and only `ALLOWED_ORIGINS` get `Access-Control-Allow-Origin`. Deploy previews are not in that list, so their Reporting API reports are dropped by the browser; legacy `report-uri` reports are sent without CORS and still arrive.

## PII rules (`supabase/functions/_shared/pii-scrub.ts`, shared by both runtimes)

- SDK v11 `dataCollection` locked down: no user info, cookies, bodies, query params, frame variables or source context; only the `User-Agent` request header. Log ingest reports `infer_ip: never`.
- `beforeSend`, `beforeSendSpan`, `beforeBreadcrumb` and `beforeSendLog` all scrub:
  - Emails → `[email]`, JWTs/long tokens → `[token]`, Stripe/Supabase keys → `[key]`, phone numbers → `[phone]`.
  - URLs lose their query string and fragment (share, unsubscribe and auth tokens live there); UUID and token-like path segments become `:id`.
  - Keys such as `email`, `password`, `*token`, `content`, `body`, `text`, `letter`, `*_text`, `full_name`, `phone`, `address` are replaced with `[Filtered]`.
  - Strings are cut at 500 characters.
  - Console breadcrumbs drop their raw argument objects; `user` keeps only `id`; `server_name` is removed.
- Page-load and navigation span names use the route pattern (`/audit/:id`), not the URL.

## Setup checklist

1. Netlify → Site configuration → Environment variables: `VITE_SENTRY_DSN` = the `univia-web` DSN, scopes Builds, all deploy contexts. Redeploy.
2. Supabase → Edge Functions → Secrets: `SENTRY_DSN` = the `univia-edge` DSN. Redeploy the functions so they pick up the shared wrapper.
3. Optional: in Sentry, project settings → Security & Privacy, turn on "Prevent Storing of IP Addresses" for both projects (belt and braces).
4. Supabase → Edge Functions → Secrets: `SENTRY_CSP_REPORT_URL` = the `univia-web` security endpoint (Sentry → project settings → Security Headers → Report URI). Deploy `csp-report` with `verify_jwt = false`.
5. Source maps: the build already publishes `.map` files, so Sentry fetches them from the site. Uploading them with `@sentry/vite-plugin` (and removing them from the public build) needs a `SENTRY_AUTH_TOKEN`; this is a follow-up.

## Follow-ups

- Privacy Policy: name Sentry as a processor (error diagnostics, no letter content, user id only).
- Alert rules (new issue, spike) and Slack/email routing.
- Upload source maps privately instead of serving them publicly.
- Distributed tracing into Edge Functions (needs `sentry-trace, baggage` in the CORS allow-list).

## Changelog

- 2026-12-05: Initial version.
- 2026-12-05: Load the SDK 8 s after load (or on first error) instead of first idle, to keep its long task out of the page-load window.
- 2026-12-11: CSP violation reports go through the `csp-report` Edge Function, which strips query strings, fragments and PII before forwarding to Sentry (#97 review).
