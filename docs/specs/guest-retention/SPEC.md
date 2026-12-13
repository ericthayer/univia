# Guest data retention

Issue #95. Rule decided by Eric in #72 (2026-12-12): guest (anonymous) letters, files and audits are deleted 30 days after creation; account data is kept until the owner deletes it or deletes the account.

## Behavior

| Data | Deleted when | Where |
|---|---|---|
| Guest audit (and its violations) | `created_at` older than 30 days | SQL, `public.purge_expired_guest_audits()` |
| Guest letter (and its share links) | `created_at` older than 30 days | Edge Function `guest-retention`: file first, then row |
| The letter's stored file in `demand-letters` | With its letter | Storage API (SQL cannot delete Storage objects) |
| Guest auth user (profile, quota claims, settings cascade) | Owns nothing and no sign-in or session activity for 30 days | Edge Function: whole `<uid>/` folder first, then the user |

"Guest" means `auth.users.is_anonymous`. A guest who signs up keeps the same user id with `is_anonymous = false`, so none of the above applies to them any more, including between the list and the delete (every delete re-checks in SQL).

The idle-guest rule matches `univia-qa/anonymous-purge/purge-inactive-anonymous-PROD.sql`, except that a session used recently also counts as activity, and the retired prototype table `user_roles` is not checked (it is not in migrations; a guest still referenced by a table without a cascade is skipped, not deleted).

## Schedule

pg_cron `guest-retention-hourly` (`41 * * * *`) runs `public.run_guest_retention()`:

1. Deletes expired guest audits.
2. If expired guest letters or idle empty guests exist, posts to the `guest-retention` function with the scan worker's Vault secrets (`scan_worker_url`, `scan_worker_secret`), like `send-alerts`.

The function works in batches of 50 for up to 40 seconds, letters first (a guest with an expired letter is not empty until it is gone). A failed file removal stops the run with the rows intact, so the next hour retries; nothing is left as an orphaned file.

## Privacy

Privacy section 5 states the 30-day guest rule.

## Out of scope

- Account data retention (kept until the owner deletes it).
- The ownerless archive (already purged, #72).
