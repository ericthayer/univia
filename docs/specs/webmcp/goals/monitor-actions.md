# Monitor actions: journeys and tool design (Lane E)

Covers skill Stages 2–4 for the three Monitor tools that change data:
`request_site_scan`, `recheck_page` and `update_issue_status`. Read tools
(`list_sites`, `get_site_status`) belong to Lane D. These tools share only the
Task 1 helpers (`resolveSite`, `fromMonitorResult`, `changeAndWait`).

## Starting states

| State | Effect on every tool |
| --- | --- |
| No Monitor access (signed out, guest, or plan without Monitor) | Tools are not registered (`enabled: useMonitorNavAccess()`), matching the hidden Monitor nav item. |
| Access, 0 sites | `resolveSite` throws "You do not monitor any sites yet." |
| Access, 1 site | Any reasonable name or hostname resolves to it. |
| Access, many sites, ambiguous query | The tool returns `needs_choice` with candidate names and does **not** act. |
| A scan is queued or running | `request_site_scan` reports the active run and does not request another. The service would reject it anyway; skipping the call saves the user's daily quota from a confusing error. |
| Manual-scan quota used (1 a day) | The service message is returned verbatim: "You can ask for one extra scan a day. Weekly scans still run on schedule." |
| Re-check quota used (10 a day per site) | Verbatim service message. |
| Issue changed since the agent read it | Verbatim `INVALID_STATE` message, or a tool-side "issue is not open / not marked fixed" error before calling the service. |
| Monitor page open vs. closed | When open, `useMonitorSite` refetches on `monitor-site` / `monitor-sites` events and the tool waits (up to 3 s) for it; `ui_refreshed` reports whether a page acknowledged. |

## Journey 1: "Scan my site now"

1. **User:** "Can you run a fresh scan on acme.com?"
2. **Agent reasoning:** The user wants a manual scan; it spends a daily quota, so it is consequential. The site is named by hostname.
3. **Call:** `request_site_scan({ site: "acme.com" })`
4. **Page:** Resolves the site, loads its latest run. No active run, so it calls `requestSiteScan`, emits `monitor-site`, and the open Monitor page refetches and shows "Scan queued".
5. **Result:** `{ "status": "requested", "site": "Acme", "ui_refreshed": true, "note": "Scans take a few minutes. Call get_site_status to see results." }`
6. **Agent reply:** "I've started a scan of Acme. It takes a few minutes; I can check the results when it's done."

Variation — run already active: result `{ "status": "already_running", "site": "Acme", "run": { "status": "running", "trigger": "scheduled", "pages_done": 3, "pages_total": 8 } }`; the agent says a scan is already in progress.

Variation — quota used: tool error with the verbatim quota sentence; the agent relays it.

## Journey 2: "Recheck the checkout page"

1. **User:** "I pushed a fix, recheck the checkout page on Acme."
2. **Agent reasoning:** One page, not a full scan. It needs the site and the page URL; the user said "checkout", which matches a path.
3. **Call:** `recheck_page({ site: "Acme", page_url: "/checkout" })`
4. **Page:** Resolves the site, matches the page by full URL, then path, then a unique partial path. Calls `requestPageRecheck`, emits `monitor-site`, waits for the refresh.
5. **Result:** `{ "status": "requested", "site": "Acme", "page_url": "https://acme.com/checkout", "ui_refreshed": true }`
6. **Agent reply:** "Re-checking https://acme.com/checkout now."

Variation — no or many matching pages: tool error listing up to 10 of the site's monitored page URLs, so the agent can ask which one.

## Journey 3: "I fixed the contrast issue"

1. **User:** "I fixed the color contrast problem on the pricing page."
2. **Agent reasoning:** Earlier, `get_site_status` listed issues with short IDs. It picks the matching issue, or uses the rule ID if that is unique.
3. **Call:** `update_issue_status({ site: "Acme", issue: "3f9a2c1d", status: "fixed", note: "Darkened button text" })`
4. **Page:** Resolves the site, loads its issues, matches the issue, checks it is `open`, calls `markIssueFixed`, emits `monitor-site`, waits for the refresh.
5. **Result:** `{ "status": "marked_fixed", "site": "Acme", "issue": { "id": "3f9a2c1d", "rule": "color-contrast", "page_url": "https://acme.com/pricing" }, "ui_refreshed": true, "note": "The next scan confirms the fix." }`
6. **Agent reply:** "Marked the contrast issue on /pricing as fixed. The next scan will confirm it."

Undo: `update_issue_status({ …, status: "open" })` calls `undoMarkFixed` and requires the issue to be `marked_fixed`.

## Referencing issues

Agents never see UUIDs in full. An issue is referenced by its **short ID**: the
first 8 characters of the issue UUID (lowercase), as `get_site_status` (Lane D)
is expected to return it. `update_issue_status` also accepts:

- the full UUID (prefix match covers it), or
- a rule ID such as `color-contrast`, when exactly one issue on the site has that rule.

If a rule ID matches several issues, the tool errors with each match's short ID and page URL so the agent can retry precisely. An ID that matches no issue on the resolved site (stale, or belonging to another site) throws.

> Assumption: Lane D's short ID is the 8-character UUID prefix. If Lane D picks another format, only `matchIssue` in `updateIssueStatus.ts` must change.

## Alternatives considered (Stage 3)

1. **One `monitor_action({ action, site, target })` tool.** Fewer tools, but a vague description, an overloaded `target`, and one annotation for both quota-spending and free actions. Rejected.
2. **Separate tools taking IDs (`site_id`, `page_id`, `issue_id`).** Precise, but forces agents to handle UUIDs from read output and invites hallucinated IDs. Rejected for sites and pages.
3. **Separate tools taking names and URLs (chosen).** Matches how users speak ("acme", "checkout page"). Issues still need an identifier because titles repeat across pages; the short ID plus rule-ID fallback is the compromise.
4. **`mark_issue_fixed` + `reopen_issue` instead of one `update_issue_status`.** Clearer verbs but doubles the surface for a symmetrical toggle. The spec signature uses one tool with `status: "fixed" | "open"`.

## Critique (Stage 4)

- *Will an agent spend the quota by accident?* `request_site_scan` carries `consequentialHint` and its description says it uses the one extra scan a day. Active runs are reported, not re-requested.
- *Ambiguous site on a consequential action?* Never guess: return `needs_choice` (non-error so the agent asks, not retries blindly).
- *Stale state?* Each call loads fresh detail before acting; the service's `INVALID_STATE` is passed through.
- *Long notes?* `note` is capped at 500 characters in the schema and re-validated in `execute` (the server allows 1,000).
- *Does the agent know the UI changed?* Each result includes `ui_refreshed`.
- *Annotations:* only `request_site_scan` is consequential. Recheck and status changes are cheap and reversible, so they carry none. Outputs echo site names and URLs the user entered; they are short and are not page content, so no `untrustedContentHint`.

## Contracts

| Tool | Input | Annotations | Service calls |
| --- | --- | --- | --- |
| `request_site_scan` | `{ site: string }` | `consequentialHint` | `listSites`, `loadSiteDetail`, `requestSiteScan` |
| `recheck_page` | `{ site: string, page_url: string }` | none | `listSites`, `loadSiteDetail`, `requestPageRecheck` |
| `update_issue_status` | `{ site: string, issue: string, status: "fixed" \| "open", note?: string (≤500) }` | none | `listSites`, `loadSiteDetail`, `markIssueFixed` / `undoMarkFixed` |

All three: gated on Monitor access; return `{ status: "needs_choice", candidates: string[] }` for an ambiguous site; throw `toolError` (verbatim service message) on failure; emit `monitor-site` and await `changeAndWait` before resolving; outputs stay under 1,500 characters and contain no full UUIDs.
