# Self-serve account deletion

## Intent

A signed-in person can permanently delete their Univia account from Account Settings, without emailing support. This is expected once paid plans are live (privacy law, app-store style norms) and is on the launch list.

## Usage

Account Settings > Danger Zone > **Delete Account** opens `DeleteAccountDialog`. The person types `DELETE` and presses **Delete my account**. On success the dialog says the account is gone; **Done** signs out locally and returns home.

```tsx
<DeleteAccountDialog
  open={open}
  subscription={subscriptionGrantsAccess(subscription) ? 'active' : loadError ? 'unknown' : 'none'}
  onClose={() => setOpen(false)}
  onDeleted={finishDeletion}
/>
```

## Architecture

| Layer | File | Role |
|---|---|---|
| Edge Function | `supabase/functions/delete-account/index.ts` | Auth, refusals, Stripe, storage, `auth.admin.deleteUser` |
| Pure rules | `delete-account/decision.ts` | Request parsing and refusals (unit tested) |
| Side effects | `delete-account/cleanup.ts` | Stripe customer delete, storage file walk + remove (unit tested with fakes) |
| Client | `src/services/account.service.ts` | `deleteMyAccount()`, typed error codes, local sign-out |
| UI | `src/components/account/DeleteAccountDialog/` | Typed confirmation dialog |
| DB | `20261205120000_account_deletions.sql` | Service-role-only log of deletions (uuid only, no email) |

Order of operations (each step stops the request on failure, so a retry resumes safely):

1. Refuse anonymous sessions (`sign_in_required`), admins (`admin_account`: demote first so the app never loses its last admin), and requests without `{ confirm: "DELETE" }` (`bad_request`).
2. **Stripe**: if `billing_customers` has a customer, `DELETE /v1/customers/{id}`. Stripe cancels every subscription immediately (no proration refund) and drops saved cards. A missing customer (404) counts as done. Invoices stay in Stripe for bookkeeping.
3. **Storage**: list `demand-letters/<uid>/` at any depth (iterative walk, 5,000-folder runaway guard) and remove in batches of 100. Supabase refuses to delete an auth user who still owns objects, and SQL cannot delete storage rows.
   Then re-read `billing_customers` and delete any Stripe customer a concurrent `billing-session` request linked meanwhile. Once the auth user is gone, `billing-session` cannot link a customer (FK fails before Checkout is created), so at worst an empty Stripe customer is left, never a payable Checkout.
4. **Auth**: `auth.admin.deleteUser(uid)` (hard delete). Every user table cascades from `auth.users` (verified in prod 2026-12-05): profiles, letters, audits, sites, scan runs, issues, Remediation Records, alerts, program applications, billing rows, quota claims. `shared_analysis_links` die with their letters. `stripe_events.user_id`, `program_applications.decided_by`, `businesses.owner_id` are SET NULL. `issue_events.run_id` is NO ACTION but is removed in the same statement (verified with a local Postgres 16 replay).
5. **Log**: insert into `account_deletions` (best effort; the account is already gone if it fails).

The Stripe webhook resolves accounts through `auth.users`, so late `customer.subscription.deleted` events for a deleted account record as `unmatched` and return 200.

## Accessibility

- MUI `Dialog` with `aria-labelledby` / `aria-describedby`; focus starts in the confirmation field.
- Confirmation field has a visible label and helper text naming the exact word.
- A polite `role="status"` region announces the deleting state and the form sets `aria-busy`. Focus returns to the confirmation field after a failure.
- The cancellation warning shows for an active plan and, worded conditionally, when the subscription could not be read.
- Errors render in `role="alert"`; the destructive button stays disabled until the word matches, and shows a busy label while working.
- Escape and backdrop close are blocked while the request runs.
- 44px+ targets, solid red destructive button (existing pattern from `ConfirmActionDialog`).

## Performance

Dialog is a small leaf component in the already lazy-loaded Account Settings route. No new dependencies.

## Out of scope / follow-ups

- Confirmation email after deletion (needs Resend template).
- Grace period / undo window (not offered; deletion is immediate).
- Prorated refunds for cancelled Monitor plans (business call).

## Implementation checklist

- [x] Edge Function with refusal rules and ordered cleanup
- [x] Shared Stripe client accepts DELETE
- [x] Client service + typed errors
- [x] Dialog with typed confirmation, wired to existing Danger Zone button (no restyle)
- [x] Migration + PROD.sql for `account_deletions`
- [x] Unit tests: decision, cleanup, service, dialog

## Changelog

- 2026-12-05: Initial spec.
- 2026-12-05: Review fixes: unbounded storage walk, late Stripe customer re-check, conditional warning for unknown subscription, live status + focus return, admin message points to another admin.
