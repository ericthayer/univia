# SPEC: Editable platform settings (`app_settings`)

**Status:** Draft, ready to pick up after launch (decision on #74, 2026-12-12)
**Extends:** `docs/specs/admin-settings/SPEC.md` §6
**Design language:** locked UI refresh + card cleanup rules. New UI reuses existing pieces (`BezelCard`, `SectionHeader`, `FilterSelect`, `TonePill`, MUI `Switch`/`TextField` with the theme `controlRadius`). No new visual patterns.

## 1. Intent

Admin Settings is view-only below Administrators. Four values that admins want to change without a release are hard-coded today. This adds one table that holds them, one admin-only write path, and readers in the places that enforce them. Every control on the page must change real behavior; no toggle ships before its reader does.

**Non-goals:** plan prices and paid-plan allowances (stay in code and Stripe), feature flags per user, A/B tests, scheduling changes for later.

## 2. Settings in scope (v1)

| Key | Type and bounds | Default (today's behavior) | Enforced by | Today's source |
|---|---|---|---|---|
| `maintenance_banner` | `{ enabled: boolean, message: string (1-200 chars, plain text), tone: 'info' \| 'warning' }` | `{ enabled: false }` | Client layout banner | none |
| `signups_open` | `boolean` | `true` | Supabase Auth "Before User Created" hook + Sign Up page | Supabase dashboard only |
| `guest_allowance` | `{ audits_per_week: int 0-10, letters_per_week: int 0-10 }` | `{ 1, 1 }` | `audit_limit_for()` no-profile branch (called by `claim_audit_run()`), `letter_quota()` anonymous branch | `20261125120000_raise_plan_limits.sql` constants, mirrored in `src/config/tierConfig.ts` `GUEST_ALLOWANCE` |
| `analysis_models` | `{ flash: ModelId, pro: ModelId }`, each from a code allow-list | `gemini-3-flash-preview`, `gemini-3-pro-preview` | `analyze-document` Edge Function | `GEMINI_MODELS` constant, mirrored in `src/config/platformConfig.ts` |

`ModelId` allow-list lives in code (`supabase/functions/_shared/analysis-policy.ts`). An admin picks among vetted models; a typo can never reach Gemini.

## 3. Data model

```sql
create table public.app_settings (
  key        text primary key check (key in ('maintenance_banner','signups_open','guest_allowance','analysis_models')),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table public.app_settings_history (
  id         bigint generated always as identity primary key,
  key        text not null,
  old_value  jsonb,
  new_value  jsonb not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);
```

- RLS on both. **No direct table grants** to `anon`/`authenticated`; all access goes through functions.
- `public.public_app_settings()` `SECURITY DEFINER`, `STABLE`, granted to `anon, authenticated`: returns only the client-safe keys (`maintenance_banner`, `signups_open`, `guest_allowance`). `analysis_models` is not exposed.
- `public.admin_app_settings()` returns all keys plus `updated_at`, `updated_by` email, and the last 20 history rows. Refuses unless `univia_is_admin()`.
- `public.admin_set_app_setting(p_key text, p_value jsonb)` refuses unless `univia_is_admin()`; validates `p_value` per key with the bounds above (server is the source of truth, the form mirrors it); upserts; writes a history row in the same transaction; returns the stored row. Invalid input raises a coded error (`invalid_setting_value`).
- `public.app_setting(p_key text)` internal helper (not granted to clients) used by SQL readers; returns `value` or `NULL`.
- `public.guest_allowance_for(p_kind text)` internal helper (`'audits'` or `'letters'`): reads `guest_allowance->>'audits_per_week'` or `->>'letters_per_week'`, returns it only if `jsonb_typeof = 'number'` and it is an integer in 0-10, else `1`. Never casts unchecked text, never returns `-1` (which means no cap in the quota logic).
- Migration seeds every key with today's defaults so behavior is unchanged on deploy.

## 4. Readers and failure behavior

Rule: **a missing or malformed value falls back to today's code default.** Settings can loosen or tighten behavior only when read successfully.

| Reader | How | Caching | On read failure |
|---|---|---|---|
| `audit_limit_for()` no-profile branch (audits) and `letter_quota()` anonymous branch (letters). `plan_audit_limit()` is untouched (returns -1 for every plan) | `guest_allowance_for('audits')` / `guest_allowance_for('letters')`, each validated before use | none (same transaction) | default 1; malformed or out-of-range values also fall back to 1 |
| `analyze-document` | service-role select of `analysis_models` at request start | module-level, 60 s TTL | `GEMINI_MODELS` constant; value not in allow-list is ignored and reported to Sentry |
| Before User Created hook (Postgres function `auth_hook_before_user_created`) | `app_setting('signups_open')` | none | allow (fail open, logged) so an outage never locks out sign-ups silently |
| Client (`useAppSettings` hook) | `rpc('public_app_settings')` on load, held in a context; revalidated on window focus and every 5 min; a successful admin save writes the returned row into the context (write-through) | context, revalidated | banner hidden, Sign Up shown, guest copy from `GUEST_ALLOWANCE` |

Client copy that states guest allowances (`GUEST_ALLOWANCE`, pricing table, quota messages in `_shared/plan-limits.ts`) reads the live numbers, so the page never promises a different limit than the server enforces. `platformConfig.ts` and `GUEST_ALLOWANCE` stay as the fallback defaults.

## 5. Sign-ups closed: scope

- Hook rejects new **email and OAuth** users with a clear message ("New accounts are paused. Try again later.").
- Hook payload carries `is_anonymous`; **anonymous guests stay allowed** so the free tools keep working. Needs a spike to confirm the hook fires for `signInAnonymously()` and what it receives (Supabase docs don't say).
- A guest converting to an account goes through `updateUser` (email change), which does not create a user, so the hook never sees it. v1 blocks conversion in the Sign Up page only. Server-side block of conversion is an open decision (§9).
- Sign Up page: when closed, form is replaced by an `EmptyState` with the message and a Sign In link. Sign In is never affected.

## 6. Admin UI

Placement on `/admin/settings` (layout grid unchanged):

- Right column: the read-only **"Analysis engine"** `SystemInfoCard` becomes **"Platform settings"** (`PlatformSettingsCard`), one `<form>` per setting group, each with its own Save button. "Environment" card stays read-only.
- Groups:
  1. **Maintenance banner**: `Switch` (labelled "Show banner"), `TextField` multiline with live character count (`aria-describedby`), tone `FilterSelect`, inline preview using the real banner component.
  2. **Sign-ups**: `Switch` "Accept new accounts". Turning it off opens a confirm `Dialog` stating the effect.
  3. **Guest allowance**: two number fields (0-10) with helper text "per calendar week, Monday UTC".
  4. **Analysis models**: two `FilterSelect`s from the allow-list.
- Each group shows "Last changed {relative time} by {email}" in `caption`.
- **Change history**: collapsible list (last 20) under the card: when, who, key, old → new (formatted, not raw JSON).
- Save disabled until the value differs; results announce via `role="status"` / `role="alert"`, matching `AdminAccessCard`.

Banner (all pages, signed in or out): rendered at the top of `<main>` in the app layout, full width of the content column, `TonePill` tone colors, icon + text. `role="status"`, text via React text nodes only (no HTML). Dismissible per session (`sessionStorage`, keyed by `updated_at` so a new message reappears).

## 7. Accessibility

WCAG 2.2 AA. Each group is a `<fieldset>` with `<legend>`; every input has a visible `<label>`; number inputs use `inputMode="numeric"` with min/max; errors tie to fields via `aria-describedby` and focus the first invalid field; confirm dialog traps focus and returns it to the switch; touch targets ≥ 44 px (48 px buttons on phones per theme).

## 8. Testing

- SQL (run in a branch DB or migration test): non-admin and anon get `insufficient_privilege` on admin functions; each key rejects out-of-bounds values; history row written per change; `public_app_settings()` never returns `analysis_models`; guest quota follows the setting and falls back when the row is deleted.
- Edge: `analysis-policy.test.ts` covers allow-list rejection and fallback; cache TTL.
- Unit (Vitest): `PlatformSettingsCard` save/disabled/confirm/error states; `MaintenanceBanner` dismissal keyed by `updated_at`; Sign Up closed state.
- E2E smoke: add mock handlers for `public_app_settings`, `admin_app_settings`, `admin_set_app_setting` (strict mock fails on unknown calls); one test saves the banner as enabled and sees it on Home without a reload (write-through), plus one asserting guest copy matches the mocked `guest_allowance`.

## 9. Open decisions (Eric)

1. **Guest → account conversion while sign-ups are closed:** client-only block (recommended for v1) or also a server check (needs a trigger on profile creation, more surface).
2. **Banner audience:** everyone (recommended) or signed-in only.
3. **Who edits:** any admin (recommended; history shows who) or a separate "owner" flag.
4. Anything else to add to v1. Recommendation: no. Each new key needs its own reader, so add keys one PR at a time.
