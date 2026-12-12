# Professional Resources page

**Intent:** `/resources` was an empty page: the `professional_resources` table has no rows, so every visitor saw "No resources found matching your criteria", and the page was only reachable from the signed-out home screen. The page now earns its place without directory data, and stays correct once vetted listings are added.

**Sections (top to bottom)**

1. **Where to start**: three `SituationCard`s mapping a situation to the Univia tool that handles it and the professional to bring in next (demand letter → Analyze Letter + attorney; fix issues → Site Audit + developer; prove conformance → Checklist + independent auditor).
2. **Trusted references**: curated public sources (`config/resourceLinks.ts`) grouped into Law & regulation, Standards & testing, Free & low-cost help. Rendered as `ReferenceLinkCard`s; every URL was checked live on 2026-11-01.
3. **Professional directory**: approved listings from `list_professional_listings` (`useProfessionalResources`, see Directory listings below). Search and filters render only when listings exist. Two empty states are distinct: no listings yet ("directory in review") vs. no matches ("clear filters").
4. **Non-endorsement note**: listings and links are not endorsements; Univia is not a law firm.

**Global access:** `Footer` shows a "Resources" link for registered (signed-in, non-anonymous) users, because the home-screen quick action disappears once signed in.

**Architecture**

- `hooks/useProfessionalResources.ts`: fetch once, derive filtered/pro-bono/paid lists with `useMemo` (replaces the effect-driven `filteredResources` state).
- `components/resources/ResourceCard`: extracted from the page. Contact is a `mailto:` link and Website an external link; each renders only when the listing has that field (they were dead buttons).
- `components/resources/ReferenceLinkCard`, `SituationCard`: presentational, data from config.
- Surfaces: `BezelCard`, `SectionHeader`, `TonePill`, `EmptyState` from the UI refresh (docs/specs/ui-refresh/SPEC.md). Control radius comes from the theme's global `controlRadius` token (16px); no page-local overrides.

**Accessibility**

- Each section is a `<section>` labelled by its `SectionHeader` heading (h2); cards use h3.
- External links open in a new tab, carry `rel="noopener noreferrer"`, and announce "(opens in a new tab)" via visually hidden text.
- Contact/Website names include the listing name for screen readers.
- Loading uses `aria-busy`; result count is announced with `aria-live="polite"`.

**Non-goals:** seeding directory rows (real listings need vetting; no placeholder people), the "More Filters" control (removed: it did nothing).

**Changelog**
- 2026-11-01: Created. Situation paths, trusted references (three per group), directory empty states, footer link.

## Directory listings (2026-12-12)

Plan approved by Eric on 2026-12-12 ([plan doc](https://claude.ai/artifact/1LM239B1Sb5awrk8tkhUph)). Built in four PRs.

**Model** (`supabase/migrations/20261212190000_professional_directory.sql`): one `professional_resources` row per applicant account, replacing the unused 2025 table (0 rows in prod).

- Categories: `ada_attorney`, `accessibility_auditor`, `remediation_developer`, `accessibility_consultant` (labels in `config/directoryConfig.ts`). Each category has its own allowed services.
- Credentials: `bar` (state required, attorneys must have one, others may not), `iaap_cpacc`, `iaap_was`, `iaap_cpwa`, `portfolio` (URL required), `other`. Only an admin sets `verified_at`.
- Status: `pending_review` → `approved` | `changes_requested` | `rejected`; `approved` → `suspended` (admin) or `withdrawn` (owner). Approval needs at least one verified credential (a verified bar admission for attorneys) and lasts 12 months; the owner reconfirms from 30 days before.
- Editing a vetted fact (category, name, organization, website, credentials, services, service area, pro bono) sends the listing back to review and clears verification. Description, contact, location, languages and pricing note edit in place.
- No rating, no hourly rates, no paid placement or lead fees.

**Access:** browsers never read the table. `list_professional_listings` (anon + authenticated) returns approved, current listings with verified credentials only. Owner and admin functions are listed in `supabase/tests/tenant-isolation-matrix.md`.

**Slices**

1. Schema, access, review functions, public read (this PR).
2. Apply form and "Your listing" status card.
3. Admin Directory review queue and emails (applicant decisions, admin notices).
4. Directory UI: credential pills, category/state/remote filters, report link, directory shown only once 5 listings are approved.

**Excluded:** overlay/widget vendors and attorneys who file ADA Title III plaintiff suits (applicants attest).

### Apply and manage (PR 2)

- `/resources/apply` (`pages/ResourcesApply.tsx`): signed-out visitors get a sign-in card; signed-in accounts see `ListingStatusCard` (status, reviewer note, reconfirm, withdraw/remove with confirmation) and `ListingApplicationForm` (new application, or edit prefilled from `my_professional_listing`). Suspended listings get no form.
- `ListingApplicationForm`: category radios, contact and service-area fields, per-category services (`CheckboxGroupField`), repeatable credentials (`CredentialFields`: bar → state select, portfolio → link), and the listing terms from `config/directoryConfig.ts` (`ATTESTATIONS`, version `ATTESTATION_VERSION`; the plaintiff-work term shows for attorneys only). Validation in `listingForm.ts` mirrors the SQL rules; the first error gets focus.
- Entry point: "Apply to be listed" link under the directory on `/resources`.

### Admin review and emails (PR 3)

- `/admin/directory` (`pages/admin/DirectoryReview.tsx`, Admin menu "Directory Listings"): Needs review / Live / Other filters (URL `?filter=`). `ListingReviewCard` shows what was submitted, each credential with a checkbox and a lookup link (state bar search, IAAP), and Approve or Reinstate (sends the ticked positions), Request changes (note required), Reject and Suspend (both ask first).
- Emails (`20261212200000_directory_emails.sql`): a trigger on status changes queues `directory_admin_notice` (to admins, on entering review) and `directory_decision` (to the owner on approve, changes requested, reject, suspend) through `email_outbox`; `send-alerts/directory-email.ts` renders them. Withdrawals, cosmetic edits and reconfirmations send nothing.
- Approvals send the credentials the admin saw (`p_reviewed_credentials`, `20261212210000_directory_decision_snapshot.sql`); the database refuses the approval if the owner changed them since.

### Public directory (PR 4)

- Hidden until `MIN_PUBLIC_LISTINGS` (5) approved listings exist (`useProfessionalResources`); below that the "Vetted listings are on the way" state shows.
- `ResourceCard`: one success pill per checked credential (`credentialBadge`: "Bar: CA", "IAAP CPWA", "Portfolio checked"), with a fuller screen reader label (`credentialBadgeLabel`), and a "Report this listing" `mailto:` link (44px touch target) (`reportListingHref`, to `DIRECTORY_REPORT_EMAIL`).
- Filters: search, Type, and Area (All Areas, Remote, and only the states some listing serves). Type and Area are in the URL (`?type=`, `?area=`). A state matches listings that serve it (`servedStates`, `matchesArea`): remote auditors, developers and consultants match every state; attorneys match only states with a checked bar admission, narrowed to the states they list when they list any.
