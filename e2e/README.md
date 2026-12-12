# E2E smoke tests

Playwright checks that the main journeys still work in a real browser:
signed-out home, pricing and sign in, email sign in, Site Audit, Analyze Letter
(upload, analysis, reopening the stored original), Monitor, Monitor Checkout
from Pricing back to a confirmed plan, and deleting an account. They run on desktop Chrome and a Pixel 7 viewport in CI
(`E2E Smoke` job) on every pull request and every push to `main`.

```sh
npm run test:e2e            # build in --mode test, serve on :4174, run all specs
npm run test:e2e -- audit   # one file
npm run test:e2e:ui         # watch mode with the Playwright UI
```

## How the backend is mocked

The app is built with `--mode test`, so `.env.test` points Supabase at the
placeholder `test-project.supabase.co`. `support/supabaseMock.ts` intercepts
every request to it and answers Auth, PostgREST tables, RPCs, Edge Functions
and Storage from in-memory rows in `support/fixtures.ts`. Every other
third-party request is blocked. Nothing needs secrets or touches production.

- Seed data per test: `supabase.seed({ table: [rows] })`. Change the signed-in
  profile with `supabase.withProfile({ tier: 'basic', is_admin: true })`.
- PATCH requests update the matching in-memory rows, so a later read sees them.
- Storage keeps uploaded files in `supabase.storage` (keyed `<bucket>/<path>`),
  signs them and serves them back from the signed URL. Signing a file that was
  never uploaded fails like Storage does.
- `billing-session` returns real-looking Stripe URLs (`STRIPE_CHECKOUT_URL`,
  `STRIPE_PORTAL_URL` in `support/fixtures.ts`). The browser never leaves the
  app: `billing.e2e.ts` routes the Checkout URL and answers with a redirect to
  the `success_url`, standing in for Stripe and its webhook.
- Change an RPC or function: `supabase.onRpc(name, handler)`,
  `supabase.onFunction(name, handler)`.
- Assert what the app sent: `supabase.callsTo('/functions/v1/analyze-document')`.
- A call the mock doesn't know (table not in `KNOWN_TABLES`, unregistered RPC
  or function) gets a 404, is attached as `unmocked-supabase-calls`, and fails
  the test. Add a handler when a feature adds a new call.
- `openNavigation(page)` returns the header nav on desktop, or opens the Menu
  drawer on phones.

Other agents or dev servers on port 4174 are reused locally
(`reuseExistingServer`), so stop them first or you may test someone else's build.

Every test also fails on an uncaught page error, so a crash on any screen
breaks the build. It also serves the `Content-Security-Policy-Report-Only`
header from `netlify.toml` (pointed at the mocked Supabase host, see
`support/csp.ts`) and fails on any violation, so a new origin or inline script
has to be added to the policy first. Specs end in `.e2e.ts` so Vitest never picks them up.

The mock answers what the UI expects; it does not prove the Edge Functions or
database work. Those keep their own tests under `supabase/`.
