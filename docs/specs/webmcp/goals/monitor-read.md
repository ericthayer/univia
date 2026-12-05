# Monitor (read) — WebMCP journeys

Lane D of [`SPEC.md`](../SPEC.md). Tools: `list_monitored_sites`, `get_site_status`.
Both are read-only, carry `untrustedContentHint` (site names, page URLs and issue
titles come from user input and scanned pages), and register only while
`useMonitorNavAccess()` is true.

## Confirmed from code (D1)

Source: `src/services/monitor.service.ts` and the Monitor migrations in `supabase/migrations/`.

| Fact | Value |
| --- | --- |
| Issue status field | `state` (not `status`): `'open' \| 'marked_fixed' \| 'resolved'` |
| Issue severity field | `severity`: `'critical' \| 'serious' \| 'moderate' \| 'minor'` |
| "Open issues" in scan counts | `state IN ('open', 'marked_fixed')` (`scan_runs.open_issues`) |
| Scan run status | `status`: `'queued' \| 'running' \| 'completed' \| 'failed'`; active = queued or running (`isRunActive`) |
| Scan trigger | `'initial' \| 'scheduled' \| 'manual' \| 'recheck'` |
| Page result status | `'pending' \| 'running' \| 'succeeded' \| 'failed'`; `accessibility_score` is 0–100 or `null` |
| Site limit | `getMonitorSiteLimit()` → `number \| null`. `null` = no cap (active admins). Otherwise `max(1, program limit, paid limit)`; falls back to 1 before the programs migration. |
| Pages per site | 25 (`PAGE_LIMIT`) |
| Extra (manual) scans | 1 per site per day; weekly scheduled scans run regardless (`SCAN_RATE_LIMIT`) |
| Page re-checks | 10 per site per day (`RECHECK_RATE_LIMIT`) |
| Remediation records | 20 per site per day (`RECORD_RATE_LIMIT`) |
| Fix note length | 1,000 characters (`NOTE_TOO_LONG`) |

`listSites()` returns only `{id, name, origin, paused, created_at}`. The last scan
time and open issue count for `list_monitored_sites` come from
`loadLatestFullScan(site.id)` per site (one query each; sites are capped by plan).

`MonitorIssue.sample_items[].snippet` is raw scanned HTML and is never returned.
No tool returns a site, page, run or issue UUID; sites are named by name or
origin and pages by URL path.

## Stage 2 — Starting states

1. Signed in, Monitor access, one site with a completed weekly scan.
2. Several sites, two sharing a word in their names ("Acme Shop", "Acme Blog").
3. A site whose first scan is still queued or running (no completed full scan).
4. A paused site.
5. No sites yet.
6. Signed in without Monitor access, or signed out → neither tool is registered.

## Stage 3 — Role-play

### Journey 1: "How is my site doing?"

**User:** How is my site doing?

**Agent** calls `list_monitored_sites({})`:

```json
{"site_count":1,"site_limit":1,"items":[{"name":"Acme Shop","origin":"https://acme.com","paused":false,"last_scan_at":"2026-11-23T09:00:00Z","open_issues":4}],"total_count":1,"page":1,"page_size":10,"next_page":null}
```

With one site, the agent continues: `get_site_status({ site: "Acme Shop" })`:

```json
{"site":{"name":"Acme Shop","origin":"https://acme.com","paused":false},"scan_in_progress":false,
 "latest_full_scan":{"completed_at":"2026-11-23T09:00:00Z","trigger":"scheduled","pages_scanned":5,"pages_failed":0,"new_issues":1,"resolved_issues":3,"open_issues":4},
 "open_by_severity":{"critical":1,"serious":2,"moderate":1,"minor":0},
 "pages":[{"path":"/pricing","score":78,"open_issues":3},{"path":"/","score":96,"open_issues":1}],"pages_total":5,
 "status_filter":"active","items":[{"title":"Buttons do not have an accessible name","rule":"button-name","severity":"critical","state":"open","page":"/pricing","elements":2}],
 "total_count":4,"page":1,"page_size":5,"next_page":null}
```

**Agent:** "Acme Shop's last weekly scan (23 Nov) found 4 open issues — 1 critical on /pricing…"

### Journey 2: "What's broken on the pricing page?"

**User:** What's broken on the pricing page of acme.com?

**Agent** calls `get_site_status({ site: "acme.com", page_url: "/pricing" })` and gets
the same envelope with `pages` reduced to `/pricing` and `items` filtered to it.

### Self-critique

- Two calls for Journey 1 is acceptable: the list is cheap and needed to pick a site
  when there are several. With one site the agent may skip the list call entirely,
  since `get_site_status` resolves the site by name or hostname.
- Per-page rows are capped (pages with the most open issues first, at most 5) so a
  25-page site stays inside the 1,500-character budget; `pages_total` says more exist.
- Issues page at 5 per page (not the default 10) because each row carries a title
  and path; the default "active" filter matches the scan's `open_issues` count.
- Issue rows identify an issue by `rule` + `page` instead of an ID, which is enough
  for the user to find it in the UI and for Lane E to act on it.

## Stage 4 — Variations

| Variation | Behaviour |
| --- | --- |
| `site` matches several sites ("acme") | Returns `{ "candidates": [{name, origin}] }`; agent asks the user to choose. |
| `site` matches nothing | Tool error: `No site matches "x". Your sites: Acme Shop, Acme Blog.` |
| No sites yet | `list_monitored_sites` returns an empty list with `site_limit`; `get_site_status` errors "You do not monitor any sites yet." |
| No access / signed out | Tools are not registered. |
| First scan not finished | `latest_full_scan: null`, `scan_in_progress: true`; `last_scan_at: null` in the list. |
| Paused site | `paused: true`; status still readable. |
| `page_url` matches several pages ("/blog") | Returns `{ "page_candidates": ["/blog", "/blog/news"] }`. |
| `page_url` matches nothing | Tool error listing up to 10 monitored page paths. |
| No issues for the filter | `items: []`, `total_count: 0`. |
| 300 issues | Page 1 of 5 items, `next_page: 2`, output ≤ 1,500 characters. |
| `status` filter | `active` (default: open + marked fixed), `open`, `marked_fixed`, `resolved`, `all`. |
| Service failure | Tool error with the `monitorErrorMessage` text (e.g. "Monitor is not enabled for this account."). |

Eval cases: [`monitor-read.evals.json`](./monitor-read.evals.json).
