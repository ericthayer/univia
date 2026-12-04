# WebMCP Task List

Plan: [`tasks/plan.md`](./plan.md)

This list is for parallel subagents using `/incremental-implementation`. Before starting, read the plan's file-ownership table and its git and commit protocol.

Every task follows the same rules:

- Commit after each block of work. Each commit uses a Conventional Commit message with scope `webmcp` and this trailer:

  ```
  Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
  ```

- Before any commit, these checks must pass:
  - `npm run typecheck`
  - `npm run lint`
  - `npx vitest run <touched tests>`
- Each tool needs:
  - an RTL test that mocks `document.modelContext.registerTool`, calls the captured `execute`, and checks the result and the UI or service side effects;
  - an entry in `budgets.test.ts`.
- Each lane writes design notes covering Stages 2–4:
  - a role-play from the agent's point of view;
  - at least 2 deliberate alternative designs;
  - the chosen tool contract.

  These notes go in `docs/specs/webmcp/goals/<lane>.md`. They must be committed before any of the lane's tool code.

---

## Phase 0 — Foundation (sequential, single agent)

### Task 0: Write WebMCP spec and integration branch
**Description:** Use the current branch `feat/webmcp-setup` as the integration branch. Write `docs/specs/webmcp/SPEC.md`, following the format of `docs/specs/monitor-launch/SPEC.md`. The spec covers:
- goals and non-goals;
- the tool inventory and gating table from the plan;
- annotation policy, error policy and output budgets;
- privacy (no PII in outputs beyond what the UI shows, and untrusted content);
- browser support and feature detection;
- acceptance criteria.

**Acceptance criteria:**
- [x] SPEC.md lists all 15 tools with gate, annotations, and owning lane.
- [x] Non-goals state: no admin tools; no autonomous audit runs; no data deletion or site creation in v1.
- [x] The spec references the skill budgets (30/500/150/1,500).

**Verification:** Docs only. Run `git diff --stat` and check that only `docs/specs/webmcp/` changed.
**Dependencies:** None
**Files:** `docs/specs/webmcp/SPEC.md`
**Scope:** XS. Commit: `docs(webmcp): add WebMCP tools spec`

### Task 1: Install use-webmcp-tool and scaffold shared infrastructure
**Description:**
- Install the pinned `use-webmcp-tool@0.4.0`.
- Add the shared helpers:
  - `src/webmcp/lib/toolOutput.ts` (paginate, truncate, JSON text result);
  - `src/webmcp/lib/errors.ts` (`toolError(msg)` and `fromMonitorResult` / `monitorErrorMessage` mapping);
  - `src/webmcp/lib/dataEvents.ts` (`emitDataChanged` / `useDataChanged` / `waitForRefresh`);
  - `src/webmcp/lib/resolveSite.ts`;
  - `src/webmcp/lib/budgets.ts` (a registry of tool definitions that `budgets.test.ts` iterates).
- Add the `src/test/webmcp.ts` mock harness. It installs a fake `document.modelContext` that captures tools by name and provides `callTool(name, args)`.
- Create `src/webmcp/WebMCPTools.tsx`. It renders `null`, feature-detects `document.modelContext`, and calls six stub hooks:
  - `useNavigationTools`
  - `useAuditTools`
  - `useResourceTools`
  - `useMonitorReadTools`
  - `useMonitorActionTools`
  - `useComplianceTools`

  Each stub lives in `src/webmcp/tools/<lane>/index.ts`.
- Mount `WebMCPTools` in `App.tsx` inside the providers.

**Acceptance criteria:**
- [x] The app renders unchanged with and without `document.modelContext`; covered by a test.
- [x] The helpers have unit tests: pagination (`next_page`, `total_count`), the 1,500-character truncation, `resolveSite` (exact, partial, ambiguous → candidates, none → error listing names), and the dataEvents round-trip.
- [x] The harness mounts a component with `useWebMCP` and invokes `execute` in tests.

**Verification:**
- `npm run typecheck`
- `npm run lint`
- `npx vitest run src/webmcp src/test`
- `npm run build`

**Dependencies:** Task 0
**Files:** `package.json`, `package-lock.json`, `src/webmcp/lib/*`, `src/webmcp/WebMCPTools.tsx`, `src/webmcp/tools/*/index.ts` (stubs), `src/test/webmcp.ts`, `src/App.tsx`
**Scope:** M. Split into 3 commits:
1. `build(webmcp): add use-webmcp-tool`
2. `feat(webmcp): add shared tool helpers`
3. `feat(webmcp): mount WebMCP tool registrar`

### ✅ Checkpoint 0 (human review before fan-out)
- [x] Full checks pass: typecheck, lint, `npm test`, build.
- [x] The human approves the SPEC and the helper APIs, because these are the contracts the lanes build on.
- [x] Dispatch lanes A–G as parallel agents in the single `feat/webmcp-setup` workbench.

---

## Phase 1 — Parallel lanes (A–G run concurrently; each lane is sequential internally)

### Lane A — Navigation & search

#### Task A1: Design navigation journeys
**Description:** Stages 2–4 for "get me to X" and "find help on Y". Map phrases to `ROUTE_PATHS` and decide which destinations are exposed. Do not expose admin routes or auth routes other than sign-in.
**Acceptance criteria:**
- [ ] The goal doc covers the destination enum with its gating, and at least 2 alternative designs.
- [ ] Contracts are written for `navigate_to_page`, `search_help` and `get_page_context`.

**Dependencies:** Checkpoint 0. **Files:** `docs/specs/webmcp/goals/navigation.md`. **Scope:** XS. Commit: `docs(webmcp): design navigation journeys`

#### Task A2: navigate_to_page and get_page_context
**Description:** `navigate_to_page({ destination, query? })` uses an enum of human destinations such as `audit`, `resources`, `monitor`, `help` and `pricing`.
- It uses `navigate()`, applies the `requiresMonitorAccess` and auth rules from `navigation.ts`, and resolves once the location changes.
- If a destination is gated, it throws an actionable error, for example: "Sign in required".
- `get_page_context()` returns the current route title and the actions available.

**Acceptance criteria:**
- [ ] Navigation resolves only after the route has changed (test with MemoryRouter).
- [ ] Gated destinations throw for a signed-out user or one without Monitor access, and succeed for a user with access.
- [ ] No annotations on `navigate_to_page`; `readOnlyHint` on `get_page_context`.

**Dependencies:** A1. **Files:** `src/webmcp/tools/navigation/{index.ts,navigateToPage.ts,getPageContext.ts,navigation.test.tsx}`. **Scope:** S. Commit: `feat(webmcp): add navigate_to_page and get_page_context`

#### Task A3: search_help
**Description:** Search `HELP_CATEGORIES`, `FEATURED_ARTICLES`, `HELP_TIPS` and `COMMON_TOPICS`. Return results paginated, each with a title, a short snippet and a deep link.
**Acceptance criteria:**
- [ ] Matching is ranked and case-insensitive; an empty result returns an empty list plus a suggestion.
- [ ] Output stays within budget and is paginated.

**Dependencies:** A1. **Files:** `src/webmcp/tools/navigation/{searchHelp.ts,searchHelp.test.ts,index.ts}`. **Scope:** S. Commit: `feat(webmcp): add search_help`

#### Task A4: Navigation schema/eval fragment
**Description:** Write `docs/specs/webmcp/goals/navigation.evals.json` with at least 6 cases, including a gated destination and an ambiguous phrase, following `evals-format.md`.
**Dependencies:** A2, A3. **Scope:** XS. Commit: `test(webmcp): add navigation eval fragment`

### Lane B — Web audit

#### Task B1: Design audit journeys
**Description:** Stages 2–4. The decision is fixed: the agent hands off by prefilling the URL and the user presses Run, so there are no autonomous paid runs. Design the history and summary tools for long finding lists.
**Dependencies:** Checkpoint 0. **Files:** `docs/specs/webmcp/goals/audit.md`. **Scope:** XS. Commit: `docs(webmcp): design audit journeys`

#### Task B2: initiate_web_audit (prefill hand-off)
**Description:**
- Add support for a `?url=` search param to `AccessibilityAudit.tsx`. It prefills the URL field, focuses Run, and does not run automatically.
- The tool validates and normalizes the URL (http/https only), navigates to `/audit?url=…`, and waits until the field shows the value.
- It returns "Ready. Ask the user to press Run audit."

**Acceptance criteria:**
- [ ] An invalid URL or a non-http scheme throws.
- [ ] The prefill is visible in the UI and `requestLighthouseAudit` is never called (asserted with a mock).
- [ ] Existing AccessibilityAudit tests still pass.

**Dependencies:** B1. **Files:** `src/pages/AccessibilityAudit.tsx`, `src/webmcp/tools/audit/{index.ts,initiateWebAudit.ts,initiateWebAudit.test.tsx}`. **Scope:** S. Commits: `feat(audit): support url prefill param` and `feat(webmcp): add initiate_web_audit`

#### Task B3: list_my_audits and get_audit_summary
**Description:** Extract a plain fetcher from `useUserAudits` if one is needed; the hook keeps working.
- `list_my_audits({ page? })` lists the user's audits: URL, date and score, paginated. It is only enabled for registered users.
- `get_audit_summary({ audit })` resolves the audit by URL phrase or by most recent. It returns the score, a count of findings by severity and the top 5 findings, all truncated, with `untrustedContentHint`.

**Acceptance criteria:**
- [ ] The tools are gated: not registered when anonymous.
- [ ] An ambiguous URL returns candidates.
- [ ] Output stays at 1,500 characters or fewer for an audit with a large number of findings (tested with a fixture of 200 findings).

**Dependencies:** B1. **Files:** `src/webmcp/tools/audit/{listMyAudits.ts,getAuditSummary.ts,*.test.ts}`, `src/hooks/useUserAudits.ts` (extraction only). **Scope:** M. One commit per tool.

#### Task B4: Audit eval fragment
**Dependencies:** B2, B3. **Scope:** XS. Commit: `test(webmcp): add audit eval fragment`

### Lane C — Professional resources

#### Task C1: Design resource journeys
**Dependencies:** Checkpoint 0. **Files:** `docs/specs/webmcp/goals/resources.md`. **Scope:** XS. Commit: `docs(webmcp): design resource journeys`

#### Task C2: find_professionals
**Description:** Extract `loadProfessionalResources()` and `filterProfessionalResources(list, term, type)` from `useProfessionalResources`. The hook then uses them, with its behavior unchanged.
- The tool signature is `({ query?, type?, location?, page? })`.
- `type` is an enum taken from `ProfessionalResource['type']`.
- It returns the name, type, location, specializations and contact URL, paginated.
- It is `readOnly` and `untrusted`.

**Acceptance criteria:**
- [ ] The existing resources page tests still pass, so the hook behaves the same.
- [ ] The type filter, the query match and pagination are tested.
- [ ] The directory is cached; repeated calls do not refetch (asserted on the mock).

**Dependencies:** C1. **Files:** `src/hooks/useProfessionalResources.ts`, `src/webmcp/tools/resources/{index.ts,findProfessionals.ts,findProfessionals.test.ts}`. **Scope:** M. Commits: `refactor(resources): extract directory loader` and `feat(webmcp): add find_professionals`

#### Task C3: get_situation_guidance
**Description:** Signature: `({ situation })`. `situation` is an enum based on `SITUATION_PATHS`, for example received a demand letter, planning a redesign, or need a VPAT. The tool returns the recommended steps and the relevant `REFERENCE_GROUPS` links.
**Acceptance criteria:**
- [ ] Every enum value maps to a path, enforced by a test that iterates over `SITUATION_PATHS`.
- [ ] Output stays within budget.

**Dependencies:** C1. **Files:** `src/webmcp/tools/resources/{getSituationGuidance.ts,*.test.ts}`. **Scope:** S. Commit: `feat(webmcp): add get_situation_guidance`

#### Task C4: Resources eval fragment
**Dependencies:** C2, C3. **Scope:** XS.

### Lane D — Monitor (read)

#### Task D1: Design Monitor read journeys
**Description:** Stages 2–4 for "How is my site doing?" and "What's broken on the pricing page?". Confirm the issue status values and severity fields from `monitor.service.ts` types.
**Dependencies:** Checkpoint 0. **Files:** `docs/specs/webmcp/goals/monitor-read.md`. **Scope:** XS.

#### Task D2: list_monitored_sites
**Description:** Wraps `listSites()`. Returns name, origin, paused flag, last scan time, open issue count and the site limit (`getMonitorSiteLimit`). Enabled only when the user has Monitor access.
**Acceptance criteria:**
- [ ] Not registered without access.
- [ ] Service errors are mapped through `monitorErrorMessage`.

**Dependencies:** D1. **Files:** `src/webmcp/tools/monitorRead/{index.ts,listMonitoredSites.ts,*.test.ts}`. **Scope:** S.

#### Task D3: get_site_status
**Description:** Signature: `({ site, page_url?, status?, page? })`.
- `resolveSite` maps the `site` phrase to a site.
- The tool calls `loadSiteDetail` and returns:
  - scan state (`isRunActive`);
  - the latest full scan;
  - per-page counts;
  - issues, paginated and optionally filtered by page or status.
- Issue text is truncated and the tool is marked `untrusted`.

**Acceptance criteria:**
- [ ] An ambiguous site returns candidates; an unknown site throws an error listing the site names.
- [ ] A fixture with 300 issues stays within budget and returns `next_page`.

**Dependencies:** D1. **Files:** `src/webmcp/tools/monitorRead/{getSiteStatus.ts,*.test.ts}`. **Scope:** S.

#### Task D4: Monitor read eval fragment
**Dependencies:** D2, D3. **Scope:** XS.

### Lane E — Monitor (actions)
These tools share `resolveSite` and the event contracts with lane D. Use only the Task 1 helpers; do not import from lane D.

#### Task E1: Design Monitor action journeys
**Description:** Stages 2–4 for "Scan my site now", "Recheck the checkout page" and "I fixed the contrast issue". Decide how agents reference issues: by page and rule, plus a short ID from `get_site_status`.
**Dependencies:** Checkpoint 0. **Files:** `docs/specs/webmcp/goals/monitor-actions.md`. **Scope:** XS.

#### Task E2: request_site_scan
**Description:** Calls `requestSiteScan` with `consequentialHint`. When a run is already active, the tool returns its status rather than starting another. It emits `dataChanged('monitor-site', id)`. `useMonitorSite` subscribes and refetches, and the tool waits for that refresh.
**Acceptance criteria:**
- [ ] An already active run is not re-requested.
- [ ] A quota or limit error is surfaced verbatim.
- [ ] The UI refreshes before the tool resolves.

**Dependencies:** E1. **Files:** `src/webmcp/tools/monitorActions/{index.ts,requestSiteScan.ts,*.test.tsx}`, `src/hooks/useMonitorSite.ts`. **Scope:** M. Commits: `feat(monitor): refresh site on data events` and `feat(webmcp): add request_site_scan`

#### Task E3: recheck_page
**Description:** Signature: `({ site, page_url })`. Resolves the page within the site, then calls `requestPageRecheck`, emits the event and waits for the refresh.
**Dependencies:** E2 (event wiring). **Scope:** S.

#### Task E4: update_issue_status
**Description:** Signature: `({ site, issue, status: 'fixed' | 'open', note? })`. Maps to `markIssueFixed` or `undoMarkFixed`. The `note` is limited to 500 characters and validated. Emits the event and waits for the refresh.
**Acceptance criteria:**
- [ ] An issue ID that is stale or belongs to another site throws.
- [ ] A round trip (fixed → open) is tested.

**Dependencies:** E2. **Scope:** S.

#### Task E5: Monitor actions eval fragment
**Dependencies:** E3, E4. **Scope:** XS.

### Lane F — Compliance extras (approved)

#### Task F1: Design compliance journeys
**Dependencies:** Checkpoint 0. **Scope:** XS.

#### Task F2: get_checklist_progress and initiate_letter_analysis
**Description:**
- `get_checklist_progress` reads the checklist and action-plan state from the same source the `/checklist` page uses.
- `initiate_letter_analysis` is a hand-off: it navigates to the letters upload page and resolves when that page is ready. It never uploads.

**Dependencies:** F1. **Scope:** M. One commit per tool.

### Lane G — Discovery

#### Task G1: public/llms.txt
**Description:** Add a concise site overview listing the primary pages, what each one does, and a note that WebMCP tools are available in supporting browsers.
**Dependencies:** Checkpoint 0. **Files:** `public/llms.txt`. **Scope:** XS. Commit: `docs(webmcp): add llms.txt`

---

## Phase 2 — Integration (single agent, sequential)

### Task I1: Integrated verification
**Description:** All lanes commit directly to `feat/webmcp-setup`. Once every lane is done, confirm the tree is clean, review the combined diff for cross-lane conflicts (for example duplicate tool names or edits outside a lane's owned files), and run the full checks.
**Acceptance criteria:**
- [x] Every lane task is committed and the working tree is clean.
- [x] Full checks are green: typecheck, lint, `npm test`, build.

**Dependencies:** All lane tasks. **Scope:** M.

### Task I2: Merge schema.json and evals.json, then audit
**Description:**
- Combine the lane fragments into `docs/specs/webmcp/schema.json` and `evals.json`.
- Run the `build-webmcp-tools` audit checklist across all tools: names, budgets, annotations, gating, untrusted content and the awaited UI. Fix the issues found, one commit per fix.
- Run `npx webmcp-evals` against Gemini. Load `GOOGLE_AI_API_KEY` from `.env.local` into the variable the CLI expects for that command only; never print, log or commit the key.

**Acceptance criteria:**
- [x] Consolidate 15 tool definitions and 48 evaluation cases; all tool references and budgets validate.
- [x] Gemini evals pass: 49/49 steps.
- [x] Full checks pass: typecheck, lint, `npm test` (671 tests), build.

**Dependencies:** I1. **Scope:** M.

### Task I3: Manual verification and PR
**Description:**
- In Chrome with WebMCP enabled, confirm in the DevTools WebMCP pane that tools register and unregister as the user signs in or out and as Monitor access changes.
- Run Lighthouse "Agentic browsing".
- Open a PR from `feat/webmcp-setup` using the repo PR template, including the exact check commands and their results.

**Acceptance criteria:**
- [ ] DevTools and Lighthouse checks complete. Currently blocked: live `https://univia.help/` reports `document.modelContext` as undefined.
- [x] Draft PR created with exact automated check results and the browser limitation documented.

**Dependencies:** I2. **Scope:** S.

### ✅ Checkpoint Final
- [x] `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` all pass.
- [x] All 15 tools (13 if lane F is deferred) pass the budget test and have execute tests.
- [ ] The human reviews the PR.
