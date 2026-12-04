# Implementation Plan: WebMCP tools for univia.help

Source spec: `docs/specs/webmcp/SPEC.md` (written in Task 0; does not exist yet)
Task list: [`tasks/todo.md`](./todo.md)

## Overview

This adds WebMCP tools to Univia's core journeys, registered on `document.modelContext`. With them, in-browser agents can run audits, find professionals, check and act on Monitor sites, and navigate or search the app without clicking through the DOM.

Tools are built with React's `useWebMCP` hook from `use-webmcp-tool` (v0.4.0, peer `react >=18`). They reuse the existing services and hooks, follow the same auth and Monitor-access rules as the UI, and every lane ships with Vitest tests.

The work follows the `build-webmcp-tools` stages. Each lane does its design work (Stages 2–4) before writing code. Schema and evals (Stage 5) are written as fragments in each lane and merged during integration.

## Architecture decisions

- **One mount point, many hook files.**
  - Task 1 creates `src/webmcp/WebMCPTools.tsx` and mounts it once in `src/App.tsx`, inside the router and auth providers.
  - The mount calls one hook per lane, such as `useNavigationTools()`.
  - Task 1 adds each lane hook as a no-op stub, so parallel lanes only edit their own file and never touch `App.tsx` or the mount.
- **Shared services, not duplicated logic.** Tools call these existing modules directly:
  - `monitor.service.ts`: `listSites`, `loadSiteDetail`, `requestSiteScan`, `requestPageRecheck`, `markIssueFixed`, `undoMarkFixed`, `getMonitorAccess`
  - `lighthouseAudit.service.ts`
  - the `useProfessionalResources` logic
  - `helpContent.ts` and `resourceLinks.ts`

  If a tool needs a hook's logic outside React, extract a plain function next to the hook instead of copying the logic.
- **UI sync through a small event bus.**
  - `src/webmcp/lib/dataEvents.ts` provides `emitDataChanged(scope, id)` and `useDataChanged`.
  - A tool that changes data emits an event, and the affected page or hook refetches.
  - The tool waits for the refresh to finish before it resolves.
- **Name-based lookup.**
  - `src/webmcp/lib/resolveSite.ts` maps a user's phrase to a Monitor site: "my bakery site", an origin, or part of a name.
  - If the phrase matches more than one site, it returns the candidates instead of picking one.
  - Agents never handle UUIDs.
- **Output budget.**
  - `src/webmcp/lib/toolOutput.ts` paginates results (`page_size`, `total_count`, `next_page`) and keeps each output at 1,500 characters or fewer.
  - `src/webmcp/lib/budgets.test.ts` checks every tool definition against the limits:

    | Field | Max characters |
    |---|---|
    | Tool name | 30 |
    | Tool description | 500 |
    | Parameter description | 150 |
- **Feature detection.** If `document.modelContext` is missing, no tools register and nothing throws.
- **Gating with `enabled`.**
  - Public: navigation, help, resources, and `initiate_web_audit`.
  - Registered (non-anonymous) users: audit history.
  - Users with Monitor access (from `useMonitorNavAccess`): Monitor read and action tools.
  - No admin tools.
- **Annotations** (per `annotations.md`):
  - `readOnlyHint` goes on pure queries only.
  - Navigation and `initiate_*` tools get no annotations.
  - `consequentialHint` goes on `request_site_scan`, because it uses the daily manual-scan quota.
  - `untrustedContentHint` goes on tools that return directory listings, audit findings, scanned page content, or issue notes.
- **Errors.** Tools throw an `Error` whose message says what to do next, for example "No site matches 'bakery'. Sites: Acme, Shop."
- **Parallel isolation.**
  - Task 1 lands on the integration branch first.
  - Lanes then run as parallel agents in the same workbench, committing directly to the integration branch.
  - Isolation comes from strict file ownership and path-scoped commits.
  - Lanes never edit `tasks/todo.md`; the coordinator ticks boxes.

## Tool inventory (contract)

Lanes may rename tools in their design notes, but must not change a tool's scope.

| Lane | Tool | Gate | Annotations |
|---|---|---|---|
| A: Navigation & search | `navigate_to_page` | Public; Monitor destinations need access | None |
| A | `search_help` | Public | readOnly |
| A | `get_page_context` | Public | readOnly |
| B: Web audit | `initiate_web_audit` | Public | None. Hand-off: prefills the URL and the user presses Run |
| B | `list_my_audits` | Registered | readOnly, untrusted |
| B | `get_audit_summary` | Public, for the user's own session audits | readOnly, untrusted |
| C: Resources | `find_professionals` | Public | readOnly, untrusted |
| C | `get_situation_guidance` | Public | readOnly |
| D: Monitor read | `list_monitored_sites` | Monitor access | readOnly, untrusted |
| D | `get_site_status` | Monitor access | readOnly, untrusted |
| E: Monitor actions | `request_site_scan` | Monitor access | consequential |
| E | `recheck_page` | Monitor access | None |
| E | `update_issue_status` (mark fixed or undo) | Monitor access | None |
| F: Compliance extras | `get_checklist_progress` | Public | readOnly |
| F | `initiate_letter_analysis` | Same as the `/letters` route guard | None. Hand-off |

## Parallel lanes and file ownership

A lane may edit only the files it owns. If a lane needs a change in a file it does not own, it stops and records the request under "Open questions" in its design notes.

| Lane | Owns |
|---|---|
| Tasks 0–1 (sequential) | `docs/specs/webmcp/SPEC.md`, `package.json`, lockfile, `src/App.tsx`, `src/webmcp/WebMCPTools.tsx`, `src/webmcp/lib/**`, `src/test/webmcp.ts` |
| A | `src/webmcp/tools/navigation/**`, `docs/specs/webmcp/goals/navigation.md` |
| B | `src/webmcp/tools/audit/**`, `src/pages/AccessibilityAudit.tsx` (URL prefill only), `docs/specs/webmcp/goals/audit.md` |
| C | `src/webmcp/tools/resources/**`, `src/hooks/useProfessionalResources.ts` (extracting the loader only), `docs/specs/webmcp/goals/resources.md` |
| D | `src/webmcp/tools/monitorRead/**`, `docs/specs/webmcp/goals/monitor-read.md` |
| E | `src/webmcp/tools/monitorActions/**`, `src/hooks/useMonitorSite.ts` (subscribing to data events only), `docs/specs/webmcp/goals/monitor-actions.md` |
| F | `src/webmcp/tools/compliance/**`, `docs/specs/webmcp/goals/compliance.md` |
| G | `public/llms.txt` |
| Integration | `docs/specs/webmcp/schema.json`, `docs/specs/webmcp/evals.json`, merges |

## Git and commit protocol (every agent)

1. **Share one workbench.** All lane agents work concurrently in the main checkout on `feat/webmcp-setup`. There are no worktrees or lane branches.
   - Never switch branches, stash, reset, rebase, or run `git add -A` / `git add .` / `git commit -a`.
   - Stage and commit only your own paths: `git add <owned paths> && git commit -m "..." -- <owned paths>`.
   - If `.git/index.lock` exists, another agent is committing; wait a few seconds and retry. Never delete the lock.
2. **Commit after each block of work.** Use Conventional Commits with the `webmcp` scope and the Copilot co-author trailer:
   1. `docs(webmcp): design <lane> journeys` for the Stages 2–4 notes.
   2. `feat(webmcp): add <tool>` with its tests. Make one commit per tool, or per tightly coupled pair of tools.
   3. `test(webmcp): add <lane> schema and eval fragments`.
3. **Check before every commit.** Run `npm run typecheck`, `npx eslint <owned paths>`, and `npx vitest run src/webmcp/lib src/test <owned test paths>`. Never commit with a failing check in your own files. If typecheck fails only in another lane's in-progress files, wait and retry; report it if it persists.
4. **Keep the branch safe.**
   - Never push or force-push.
   - Never edit another lane's files.
   - Leave none of your owned paths uncommitted when you finish.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| WebMCP is behind an origin trial or browser flag, and `use-webmcp-tool` is pre-1.0 | Medium | Detect the feature before registering, pin the package version, and mock `document.modelContext` in tests |
| Audit runs use Lighthouse quota and cost money | High | Make `initiate_web_audit` a hand-off only, so the user presses Run |
| Manual Monitor scans are limited by a daily quota | High | Mark the tool `consequentialHint` and pass the service's quota error through unchanged |
| The agent acts on the wrong site or issue | High | `resolveSite` returns candidates when a match is ambiguous, and tools reject stale IDs |
| Prompt injection through scanned page text, directory entries, or notes | High | Mark these tools `untrustedContentHint`, never echo raw HTML, and truncate output |
| Merge conflicts between lanes | Medium | Strict file ownership, plus lane hook stubs wired in during Task 1 |
| Monitor code is still in progress | Medium | `feat/webmcp-setup` already contains the Monitor work; lanes D and E stop and report if a Monitor API they need is missing |

## Decisions (approved)

- Integration branch: `feat/webmcp-setup` (the current branch). Lanes run as parallel agents in this single workbench and commit directly to it (no lane branches or worktrees).
- Lane F (compliance extras) is in scope.
- `tasks/` is committed.
- Integration runs `webmcp-evals` against Gemini using `GOOGLE_AI_API_KEY` from `.env.local`, which stays uncommitted.
