# Free Education and Nonprofit & School plans

Status: built (this PR). Decision: Eric, 2026-11-29, "Two tracks".

## Goal

Teachers, students, schools, nonprofits and human-service organizations get Monitor at no cost, renewed every 12 months, with eligibility checked before access is granted.

## Plans

| | Education | Nonprofit & School |
|---|---|---|
| Who | Teachers, students, school staff | Nonprofits, schools, districts, libraries, human-service orgs |
| Verification | Confirm a school email by link. Academic domains (`.edu`, `.k12.xx.us`, `.edu.xx`, `.ac.xx`) are approved on confirmation. Other domains need the school website and go to admin review after confirmation. | Application (type, name, website, EIN for nonprofits, role, note). Admin checks the EIN in the IRS Tax Exempt Organization Search (or the school in NCES) and whether the applicant's email domain matches the website. |
| Monitor sites | 1 (non-commercial use) | 3 |
| Term | 12 months | 12 months |

Not used: Candid/GuideStar API, TechSoup validation (paid partner programs; the IRS data is free and is their source). Non-US nonprofits: not supported yet.

## Data model

`program_applications` (one row per application; an approved row is the membership).
Statuses: `awaiting_email` → `approved` | `pending_review` → `approved` | `declined`; `approved` → `expired` | `revoked` | `superseded` (renewed); `withdrawn`.

- One open application and one active membership per account; one active membership per school email.
- Only a SHA-256 hash of the 64-hex confirmation token is stored on the application; the raw token is in the queued email's payload (service role only). Tokens expire after 48 hours; unconfirmed requests are dropped after 7 days.
- No new tier id. Approval sets `user_profiles.tier = 'pro'` (only from `basic`) and stores `previous_tier`; expiry or revocation restores it if the account is still on `pro`. Sites and history are kept.
- `monitor_enabled_for()` includes active memberships; `create_site()` uses `monitor_site_limit_for()` (admins uncapped, programs 1 or 3, everyone else 1).

## Flows

- `/programs`: plan details, the caller's status, and the forms. Signed-out visitors are sent to sign up.
- `/programs/verify?token=`: asks before confirming (link scanners), then calls the `program-verify` Edge Function (no JWT), which calls `confirm_program_email()` with the service role.
- Account Settings, plan card (`ProgramPlanPanel`): program name, the end date and "Renewal opens on" (30 days before the end); in the last 30 days, "Renew soon" with a link to `/programs`. Advent says it can't be renewed, and that the account moves to Free only when no paid subscription continues. An expired plan shows the date it ended while the account is on Free.
- `/admin/programs`: Needs review / Active / Closed. Approve (12 months), Decline (optional note emailed), End plan now (note shown to the applicant).
- Renewal opens 30 days before the end date; approval adds 12 months to the time left.
- `run_program_maintenance()` daily (pg_cron `programs-daily`, 06:17 UTC): expires memberships, queues the 30-day reminder, drops stale unconfirmed requests.

## Email

Program emails reuse `email_outbox` and `send-alerts`: `program_verify`, `program_decision`, `program_renewal`, `program_admin_notice` (to every active admin). Recipient and payload are written when queued; scan-alert behavior is unchanged.

## Revenue reporting

Admin Billing excludes active program members from paid accounts and estimated MRR.

## Copy rules

Describe what the plans include. No compliance, lawsuit or legal-advice claims.

## Deploy order

1. Deploy `send-alerts` (handles program emails) and `program-verify` (`verify_jwt = false`).
2. Run the migration SQL.
Running the SQL first would let the old `send-alerts` fail program emails as `bad_payload`.

## Changelog

- 2026-12-11: Account Settings shows the program, end date and renewal date (#107). `my_program_status()` adds `expires_at` to `last_closed` (20261211120000_program_status_end_date) so an expired plan's end date is known.
