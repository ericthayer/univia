# SPEC: WebMCP tools

**Status:** Draft. Phase 0 (spec and shared scaffolding) in progress
**Branch:** `feat/webmcp-setup`; lanes run as parallel agents committing directly to it
**Plan:** [`tasks/plan.md`](../../../tasks/plan.md) · **Tasks:** [`tasks/todo.md`](../../../tasks/todo.md)
**Design language:** No new UI. Tools reuse existing pages, services and hooks. Any visible change (such as an audit URL prefill) must match the current page exactly.

> This repository is public. Keep account data, keys and unpatched security detail out of this file, the schema, and the evals.

## 1. Intent

In-browser AI agents should be able to help a Univia user with the journeys the UI already supports: run an audit, find a professional, check Monitor sites, act on Monitor issues, and navigate or search help. They do this by calling WebMCP tools registered on `document.modelContext`, instead of clicking through the DOM.

Tools are a thin layer over existing code. They follow the same auth and Monitor-access rules as the UI, and never do more than the signed-in user could do by hand.

### Goals

1. Fifteen tools across lanes A–F, plus `public/llms.txt` (lane G). See section 3.
2. Every tool gated by the same rule as the matching UI route or control.
3. Every tool covered by Vitest tests through a mocked `document.modelContext`.
4. Every tool definition within the skill budgets (section 4).
5. In browsers without WebMCP, nothing registers and nothing breaks.

### Non-goals (v1)

- **No admin tools.** Nothing under `/admin` is exposed.
- **No autonomous audit runs.** `initiate_web_audit` and `initiate_letter_analysis` are hand-offs: they prefill the page and the user presses Run. Lighthouse and Gemini quota is only spent by a person.
- **No data deletion and no site creation.** No tool creates, pauses or deletes Monitor sites or pages, deletes audits or letters, or changes billing or account settings.
- No new backend endpoints, RLS changes, or Edge Functions.
- No declarative (`toolname` form attribute) tools.

## 2. Architecture

- **One mount.** `src/webmcp/WebMCPTools.tsx` renders `null` and is mounted once in `src/App.tsx`, inside `AuthProvider` and the router. It calls one hook per lane. Lanes edit only their own hook file.
- **Lane hooks.** `src/webmcp/tools/<lane>/index.ts` exports `use<Lane>Tools()`, which calls `useWebMCP` from `use-webmcp-tool` once per tool.
- **Shared helpers** in `src/webmcp/lib/`:
  - `toolOutput.ts`: pagination and the 1,500-character output cap.
  - `errors.ts`: actionable errors and Monitor result mapping.
  - `dataEvents.ts`: a small event bus, so a tool that changes data can make the open page refetch and wait for it.
  - `resolveSite.ts`: maps "my bakery site", an origin, or part of a name to one Monitor site, or returns candidates.
  - `budgets.ts`: a registry of tool definitions, checked by `budgets.test.ts`.
- **Services, not copies.** Tools call `src/services/monitor.service.ts`, `src/services/lighthouseAudit.service.ts`, `src/config/helpContent.ts`, `src/config/resourceLinks.ts`, and the `useProfessionalResources` loader. If logic lives in a hook, extract a plain function next to it rather than copying it.
- **Test harness.** `src/test/webmcp.ts` installs a fake `document.modelContext`, captures tools by name, and exposes `callTool(name, args)`.

## 3. Tool inventory

Lanes may rename a tool in their design notes. They may not change its scope or gate.

| Lane | Tool | Gate | Annotations |
|---|---|---|---|
| A: Navigation & search | `navigate_to_page` | Public; Monitor destinations need Monitor access | None |
| A | `search_help` | Public | `readOnlyHint` |
| A | `get_page_context` | Public | `readOnlyHint` |
| B: Web audit | `initiate_web_audit` | Public | None. Hand-off: prefills the URL; the user presses Run |
| B | `list_my_audits` | Registered (non-anonymous) | `readOnlyHint`, `untrustedContentHint` |
| B | `get_audit_summary` | Public, own session audits only | `readOnlyHint`, `untrustedContentHint` |
| C: Resources | `find_professionals` | Public | `readOnlyHint`, `untrustedContentHint` |
| C | `get_situation_guidance` | Public | `readOnlyHint` |
| D: Monitor read | `list_monitored_sites` | Monitor access | `readOnlyHint`, `untrustedContentHint` |
| D | `get_site_status` | Monitor access | `readOnlyHint`, `untrustedContentHint` |
| E: Monitor actions | `request_site_scan` | Monitor access | `consequentialHint` (uses the daily manual-scan quota) |
| E | `recheck_page` | Monitor access | None |
| E | `update_issue_status` (mark fixed or undo) | Monitor access | None |
| F: Compliance extras | `get_checklist_progress` | Public | `readOnlyHint` |
| F | `initiate_letter_analysis` | Same as the `/letters` route guard | None. Hand-off |
| G: Discovery | `public/llms.txt` (not a tool) | Public | — |

**Gates** use the hook's `enabled` option, so a tool the user cannot use is unregistered rather than refused:

- Public: always enabled.
- Registered: the auth user exists and is not anonymous.
- Monitor access: `useMonitorNavAccess()` returns true.

## 4. Policies

### Annotations

Follows the skill's `annotations.md`. Hints are opt-in; never declare a hint as `false`.

- `readOnlyHint` only on pure queries. Navigation and hand-off tools change what the user sees, so they get none.
- `untrustedContentHint` on any output with user- or third-party-authored text: directory entries, audit findings, scanned page content, site names, issue notes.
- `consequentialHint` only on `request_site_scan`.

### Errors

- Tools throw an `Error` whose message tells the agent what to do next. Example: `No site matches "bakery". Your sites: Acme, Shop.`
- Monitor service failures pass the service's user-facing message through unchanged, for example the daily-scan quota message.
- Never include stack traces, SQL, raw error codes, or IDs the user cannot see.

### Output budgets

From the `build-webmcp-tools` skill:

| Field | Max characters |
|---|---|
| Tool name | 30 |
| Parameter name | 30 |
| Tool description | 500 |
| Parameter description | 150 |
| Tool output | 1,500 |

List outputs paginate with `page_size`, `total_count` and `next_page` (`null` on the last page). Output over 1,500 characters is shrunk (fewer items first, then truncated) and marked `truncated: true`. `budgets.test.ts` checks every registered definition.

### Privacy and untrusted content

- Outputs contain no personal data beyond what the same page shows the same user: no emails, other users' data, tokens, or internal IDs.
- Agents never handle UUIDs. Tools take names, origins, URLs or short labels and resolve them in the browser.
- Untrusted text is returned as plain data fields, never HTML, and is truncated.
- Tools only call Univia's existing services. They send nothing to third parties.

## 5. Browser support and feature detection

- WebMCP is pre-standard (origin trial or browser flag), and `use-webmcp-tool` is pre-1.0, so the package is pinned to an exact version.
- `WebMCPTools` checks for `document.modelContext` itself. Only when it exists does it render the inner registrar that calls the lane hooks. Without it, no tool registers, nothing throws, and the app renders exactly as before. A test covers both cases.
- Tests use `src/test/webmcp.ts`, never a real browser implementation.

### Library notes (`use-webmcp-tool@0.4.0`)

Verified against the installed package in Task 1.

- API: `useWebMCP<Args, Result>({ name, description, inputSchema?, outputSchema?, annotations?, execute(args, { signal }), enabled?, formatOutput?, onError? })` returns `{ supported, registered, error }`. This matches the plan.
- Types come from its dependency `webmcp-types@0.1.x`: `WebMCP.ToolAnnotations` (including `consequentialHint` and `untrustedContentHint`) and `Document.modelContext?`. Import `WebMCPOptions` from `use-webmcp-tool` to load them; do not declare these globals by hand.
- Re-registration depends on `name`, `description`, the JSON of the schemas and annotations (key-order sensitive), and `enabled`. Hoist schemas and annotations to module constants.
- `execute`, `formatOutput` and `onError` are kept in refs, so closures may capture current state without re-registering.
- Results: a string becomes one text block; an object becomes JSON text; `null` or `undefined` becomes empty content; an already-shaped `{ content: [...] }` passes through; a thrown or returned `Error` becomes `{ isError: true }` with its message.
- Registration: `document.modelContext.registerTool(tool, { signal })`. Aborting the signal unregisters the tool.
- **Deviation from the plan:** when `document.modelContext` is missing, each `useWebMCP` call polls every 500 ms for up to 10 seconds for a late-injected API. With 15 tools that would be 15 timers on every page load. `WebMCPTools` therefore does one shared check (`useModelContextSupported`, same 500 ms × 20 window) and mounts the lane hooks only once the API exists. Late injection by an extension still works.
- The package has no `title` option. Tools are named by `name` alone.

## 6. Acceptance criteria

- [ ] All 15 tools register when WebMCP is supported and their gate passes, and are absent otherwise.
- [ ] Each tool has Vitest tests for success, gate, and error paths through the harness.
- [ ] `budgets.test.ts` passes for every tool definition.
- [ ] No tool output exceeds 1,500 characters; lists paginate.
- [ ] Hand-off tools never start an audit or analysis by themselves.
- [ ] Actions that change data make the open page refresh before the tool resolves.
- [ ] Without `document.modelContext`, the app renders and behaves exactly as before.
- [ ] `docs/specs/webmcp/schema.json` and `evals.json` exist, and the evals pass at integration.
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` pass.

## 7. Work plan

### Phase 0: Spec and scaffolding
- [x] Task 0: this spec.
- [x] Task 1: install `use-webmcp-tool`; add shared helpers, the harness, the mount and lane stubs.

**Done when:** Checkpoint 0 in `tasks/todo.md` passes.

### Phase 1: Lanes A–G (parallel agents, one workbench)
- [ ] Each lane writes `docs/specs/webmcp/goals/<lane>.md` (skill Stages 2–4), then its tools and tests, then schema and eval fragments.

**Done when:** every lane's tasks are committed and its checks pass.

### Phase 2: Integration
- [ ] Verify the combined tree, assemble `schema.json` and `evals.json`, run `webmcp-evals`, and run the full checks.

**Done when:** section 6 is fully ticked.
