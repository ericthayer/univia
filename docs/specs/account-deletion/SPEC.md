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
| Edge Function | `supabase/functions/delete-account/index.ts` | Auth, refusals, Stripe, storage, confirmation email, `auth.admin.deleteUser` |
| Pure rules | `delete-account/decision.ts` | Request parsing and refusals (unit tested) |
| Side effects | `delete-account/cleanup.ts` | Stripe customer delete, storage file walk + remove (unit tested with fakes) |
| Confirmation email | `delete-account/confirmation.ts` | Hold (or reuse on retry), release or drop the `account_deleted` row in `email_outbox` (unit tested with fakes) |
| Email template | `send-alerts/account-email.ts` | Builds the confirmation in the shared one-card layout (unit tested) |
| Client | `src/services/account.service.ts` | `deleteMyAccount()`, typed error codes, local sign-out |
| UI | `src/components/account/DeleteAccountDialog/` | Typed confirmation dialog |
| DB | `20261205120000_account_deletions.sql` | Service-role-only log of deletions (uuid only, no email) |
| DB | `20261211120000_account_deletion_email.sql` | `account_deleted` outbox kind; `email_outbox.user_id` nullable, and NULL for this kind only |

Order of operations (each step stops the request on failure, so a retry resumes safely):

1. Refuse anonymous sessions (`sign_in_required`), admins (`admin_account`: demote first so the app never loses its last admin), and requests without `{ confirm: "DELETE" }` (`bad_request`).
2. **Confirmation email (held)**, before anything is deleted: capture the address from the signed-in user and insert one `email_outbox` row: `kind = 'account_deleted'`, `user_id = NULL`, `to_email`, payload `{ type, plan_cancelled, deleted_at }` and `not_before = 'infinity'`, so the worker cannot send it yet. `email_outbox.user_id` cascades from `auth.users`, so the row deliberately has no user id (a check constraint enforces NULL for this kind and NOT NULL for every other kind). `plan_cancelled` is true when the account had an open subscription. If a held row for the same address is left from a failed earlier attempt, it is reused and its `plan_cancelled` kept (ORed): once Stripe has deleted the customer, the `customer.subscription.deleted` webhook can mark the plan canceled before the retry, so the retry's own read would miss it. No other personal data. An account without a usable address is deleted without an email; a database error stops the request (`queue_email`).
3. **Stripe**: if `billing_customers` has a customer, `DELETE /v1/customers/{id}`. Stripe cancels every subscription immediately (no proration refund) and drops saved cards. A missing customer (404) counts as done. Invoices stay in Stripe for bookkeeping.
4. **Storage**: list `demand-letters/<uid>/` at any depth (iterative walk, 5,000-folder runaway guard) and remove in batches of 100. Supabase refuses to delete an auth user who still owns objects, and SQL cannot delete storage rows.
   Then re-read `billing_customers` and delete any Stripe customer a concurrent `billing-session` request linked meanwhile. Once the auth user is gone, `billing-session` cannot link a customer (FK fails before Checkout is created), so at worst an empty Stripe customer is left, never a payable Checkout.
5. **Auth**: `auth.admin.deleteUser(uid)` (hard delete). Every user table cascades from `auth.users` (verified in prod 2026-12-05): profiles, letters, audits, sites, scan runs, issues, Remediation Records, alerts, program applications, billing rows, quota claims. `shared_analysis_links` die with their letters. `stripe_events.user_id`, `program_applications.decided_by`, `businesses.owner_id` are SET NULL. `issue_events.run_id` is NO ACTION but is removed in the same statement (verified with a local Postgres 16 replay).
   If this or any step after the email is queued fails, the held row stays held (never sent, so nobody is told an account was deleted when it was not). It is kept when it says a plan was cancelled, so a retry still says so, and removed otherwise.
6. **Release**: set the row's `not_before` to now (tried twice; best effort). `send-alerts` sends it on its next run: subject "Your Univia account was deleted", stating the account and its letters and files were deleted, and, when `plan_cancelled`, that the paid plan was cancelled and will not renew. No button, no other personal data.
7. **Log**: insert into `account_deletions` (best effort; the account is already gone if it fails).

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

- Grace period / undo window (not offered; deletion is immediate).
- Prorated refunds for cancelled Monitor plans (business call).

## Implementation checklist

- [x] Edge Function with refusal rules and ordered cleanup
- [x] Shared Stripe client accepts DELETE
- [x] Client service + typed errors
- [x] Dialog with typed confirmation, wired to existing Danger Zone button (no restyle)
- [x] Migration + PROD.sql for `account_deletions`
- [x] Unit tests: decision, cleanup, service, dialog
- [x] Confirmation email: held outbox row before the auth delete, released after; `send-alerts` template; migration + PROD.sql; unit tests

## Changelog

- 2026-12-05: Initial spec.
- 2026-12-05: Review fixes: unbounded storage walk, late Stripe customer re-check, conditional warning for unknown subscription, live status + focus return, admin message points to another admin.
- 2026-12-11: Confirmation email after deletion moved into scope (#99): `account_deleted` outbox kind with no user id (survives the cascade), queued held before the auth delete and released after; template in `send-alerts`. Deploy `send-alerts` before `delete-account`.
- 2026-12-11: The held email row is queued before Stripe and reused on retry, so `plan_cancelled` survives a partial failure after the Stripe customer was deleted (review on #118).
