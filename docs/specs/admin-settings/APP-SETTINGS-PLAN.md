# PLAN: Editable platform settings

Spec: `APP-SETTINGS-SPEC.md` (same folder). Tracking: #74. Pick up after paid launch.

**Size:** 4 PRs, about 3-4 agent days plus Eric's prod steps. Each PR leaves prod behavior unchanged until the next one turns it on.

| # | PR | Contents | Depends on | Prod steps (Eric) |
|---|---|---|---|---|
| 0 | Spike (no PR) | In a Supabase branch DB: confirm Before User Created hook fires for `signInAnonymously()` and exposes `is_anonymous`; time the 60 s TTL read in `analyze-document`. Record findings in the spec §5. | none | none |
| 1 | `feat(db): app_settings table and admin RPCs` | Migration: tables, RLS, seed defaults, `app_setting`, `public_app_settings`, `admin_app_settings`, `admin_set_app_setting` with per-key validation and history. Prod SQL file in `univia-qa/app-settings/`. SQL tests. | 0 | Run prod SQL in the SQL editor. No behavior change (nothing reads it yet). |
| 2 | `feat(settings): server readers` | `guest_allowance_for()` helper; `audit_limit_for()` no-profile branch and `letter_quota()` anonymous branch read it with validated fallback (migration). `analyze-document` reads `analysis_models` with allow-list, TTL cache, Sentry on bad value. Hook function `auth_hook_before_user_created`. Tests. | 1 | Run prod SQL; deploy `analyze-document`. Leave the Auth hook **disabled**. Seeded defaults keep behavior identical. |
| 3 | `feat(admin): Platform settings card, banner, sign-ups gate` | `useAppSettings` context; `PlatformSettingsCard` replacing "Analysis engine" card; change history list; `MaintenanceBanner` in layout; Sign Up closed state; live guest copy (`GUEST_ALLOWANCE`, pricing, quota messages). E2E mock handlers + banner smoke test. QA screenshots light/dark, 375 and desktop. | 2 | After merge and a branch-DB test of the hook (email sign-up blocked when closed, anonymous guest allowed): enable the Before User Created hook in Dashboard → Auth → Hooks, pointing at `auth_hook_before_user_created`. |
| 4 | `docs: settle admin settings spec` | Update `SPEC.md` §2/§6 to "Implemented"; remove `platformConfig.ts` mirror comments that no longer apply; close #74. | 3 | Smoke test in prod: toggle banner, set guest letters to 2 and back, close and reopen sign-ups (a test email sign-up is refused while closed), confirm history shows each change. |

## Risks

| Risk | Mitigation |
|---|---|
| Admin sets guest allowance to 0 and the free tools break for everyone | Bounds allow 0 deliberately (abuse lever); the form warns "Guests can't use the tools" when 0 is chosen. |
| Hook misconfigured blocks all sign-ups | Hook fails open on read errors; PR 2 ships it disabled; enable only after a branch-DB test. |
| Client copy drifts from server limit | Copy reads `public_app_settings()`; code constants are fallback only. |
| Bad model ID breaks letter analysis | Allow-list in code; unknown value ignored and reported. |
| Strict e2e mock fails on new RPC calls | PR 3 adds handlers in the same PR. |

## Ready-to-start checklist

- [ ] Paid launch shipped
- [ ] Eric answered spec §9 decisions 1-3 (defaults apply if not)
- [ ] Spike 0 done
