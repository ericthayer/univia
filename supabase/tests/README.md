# Supabase database tests

Run these only against a disposable database built from `supabase/migrations/`, as a superuser. Each file runs in one transaction and rolls back. Never run them against production.

| File | Covers | Style |
|---|---|---|
| `accounts-behavior.sql` | Sign-up creates a profile, guests convert, email sync, profile saving, protected profile fields, admin access | pgTAP |
| `tenant-isolation-behavior.sql` | Owners, other users, guests and signed-out visitors on audits, violations and letters; letters and audits always have an owner; deleting an account deletes its data | pgTAP |
| `plan-limits-behavior.sql` | Monthly audit allowance by plan and for guests, release of failed runs, letter allowance by plan, letters that cannot be backdated, plan changes setting the limit, and what browsers can and cannot call | pgTAP |
| `monitor-scans-behavior.sql` | Who can use Monitor, adding sites and pages (limits, URL rules), owner-only reads, the scan queue (claims, retries, crashed workers), issue diffing across runs (detected, resolved, reopened, fix confirmed or not), weekly scheduling, pausing, losing access, append-only history, account deletion | pgTAP |
| `monitor-alerts-behavior.sql` | Scan alerts: which runs queue an email, the send queue (claims, retries, final failures), alert settings and unsubscribe tokens, losing access, account deletion, and that browsers cannot reach the outbox | pgTAP |
| `monitor-fix-tracker-behavior.sql` | Marking an issue fixed (notes, owners only, Monitor access), undo, the order of history events, one-page re-checks (queued, blocked while a scan runs, daily limit, other pages untouched, weekly schedule unchanged), fix confirmed or not after a re-check, removed pages, and what browsers cannot call | pgTAP |
| `monitor-remediation-record-behavior.sql` | Who can make a record, period rules, the contents returned match what was fingerprinted, owner-only reads, public verification, later activity leaving a record unchanged, altered or removed history no longer matching, the daily limit, account deletion | pgTAP |
| `free-programs-behavior.sql` | Free Education and Nonprofit & School plans: domain rules, applying (guests refused, validation, one at a time), school email confirmation (academic approved, others to review, one use, one address per membership), admin review and revocation, Monitor access and site caps, renewal adding time, expiry restoring the tier, reminder emails | pgTAP |
| `advent-free-year-behavior.sql` | Advent 2026 claim code: guests refused, wrong code, one claim per account (also after expiry), no claim on top of another free plan, cap and claim window, no email or renewal reminder, expiry restoring the tier, what browsers can call | Plain SQL `ASSERT` |
| `billing-behavior.sql` | Paid Monitor subscriptions: only the service role applies Stripe events, replays change nothing, matching by metadata or customer, refused takeovers, access and site caps through active, past due, unpaid and cancelled, weekly scans stopping when a plan ends and restarting on payment or resubscribe, sites and history staying readable, free plans and the allow-list surviving a plan ending, the tier given back (never lowering a hand-set tier), paid and free plans together, owner-only reads, account deletion | pgTAP |
| `professional-directory-behavior.sql` | Professional directory: browsers cannot read the table, applying (guests refused, validation per category, applicants cannot self-verify), admin review (verified credential required, notes required), public visibility, cosmetic vs. vetted edits, reconfirmation and lapsing, suspension, withdrawal, account deletion, and the emails queued for admins and owners (20261212200000) | Plain SQL `ASSERT` |
| `guest-retention-behavior.sql` | Guest data retention: only expired guest audits (with violations) and letters (with share links) are listed and deleted, recent guest data and account data are kept however old, a guest who signs up mid-run keeps everything, only idle empty guests are deleted (a recently used session counts as activity), browsers cannot call any of it, the hourly job is scheduled. Needs an `auth.sessions` stub on the bare image | Plain SQL `ASSERT` |
| `letter-sharing-behavior.sql` | Share-link creation, lookup, expiry and revocation | Plain SQL `ASSERT` |

`tenant-isolation-matrix.md` lists who may do what. Update it with any policy change.

## Running locally

The `public.ecr.aws/supabase/postgres` image provides `auth` and `storage` schemas, but not every column or function that Supabase's services add at runtime. Before applying migrations to a bare container, add `auth.users.is_anonymous`, `storage.buckets`, `storage.objects` and `storage.foldername()`. Apply migrations in filename order, then run each file with `psql -v ON_ERROR_STOP=1`. pgTAP files print `ok` / `not ok` lines; the plain SQL file stops on the first failed assertion.

Production applies migrations as `postgres`, which does not own `auth.users`. A migration that drops or replaces a trigger on that table will fail there even if it passes as a superuser.

## Legacy ownership gate

`20261107214000_tenant_isolation.sql` refuses to run while any audit or letter has no owner. This is intentional: there is no safe automatic owner for those rows. Resolve them first (Monitor launch SPEC, Decision 1). Do not assign them to an admin or to whoever is signed in.

`20261108023428_require_audit_owner.sql` has the same gate for audits. It runs after the `run-lighthouse-audit` version that rejects key-only calls (production version 34).
