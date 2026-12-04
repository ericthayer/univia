# WebMCP goals: Web audit (Lane B)

Stages 2–4 of the build-webmcp-tools workflow for the audit journeys. The product decision is fixed: **an agent never starts a Lighthouse run.** It prefills the audit form and the user presses **Run Audit**, because every run spends quota. See [`../SPEC.md`](../SPEC.md).

## Goal portfolio

| # | User goal | Tool | Gate | Annotations |
| --- | --- | --- | --- | --- |
| G1 | "Check my site for accessibility problems." | `initiate_web_audit` | Public | None (hand-off) |
| G2 | "What have I audited before?" | `list_my_audits` | Registered (non-anonymous) | `readOnlyHint`, `untrustedContentHint` |
| G3 | "How did my last audit go? What should I fix first?" | `get_audit_summary` | Public; own session audits only (RLS) | `readOnlyHint`, `untrustedContentHint` |

Out of scope: running, re-running, deleting, or pinning audits; exporting reports; comparing two audits. The UI handles those.

## Starting states

| State | Route | Auth | Audit data | What the agent can do |
| --- | --- | --- | --- | --- |
| S1 | Any page | None (no session yet) | None | G1 only. `get_audit_summary` explains that there are no audits yet. |
| S2 | `/audit` | Anonymous session | 1–3 audits from this browser | G1, G3. `list_my_audits` is not registered. |
| S3 | `/dashboard` | Registered | 0 audits | G1. G2 and G3 return an empty or "no audits yet" result. |
| S4 | Any page | Registered | Many audits (more than one page) | G1, G2 with pagination, G3 by URL phrase or most recent |
| S5 | `/audit` mid-run | Any | A run is in progress | G1 still navigates, but the field is disabled. The agent tells the user to wait for the current run. |

## Tool designs

### `initiate_web_audit`

- **Description (what + when):** "Opens the website audit page with the address filled in, ready for the user to start it. Use when the user wants to check a website's accessibility. It does not run the audit: tell the user to press Run Audit, because each run uses their audit allowance."
- **Input:** `{ url: string }`, which is a website address. A bare domain such as `example.com` is accepted.
- **Behavior:**
  1. Trims the input and adds `https://` when there is no scheme. Any scheme other than http or https throws an error, and so does an unparsable host. An `http://` address is upgraded to `https://`, because the audit service accepts only HTTPS.
  2. Navigates to `/audit?url=<encoded>`.
  3. The page copies the parameter into the Website Address field, runs the usual validation, focuses **Run Audit**, and removes the parameter so a later hand-off with the same address prefills again.
  4. The tool waits up to 5 seconds, honouring the `signal`, for the field to show the address.
- **Output:** `{ "status": "ready", "url": "https://example.com/", "message": "Ready. Ask the user to press Run audit." }`
- **Never** calls `requestLighthouseAudit`. A test asserts this with a mock.
- **No `readOnlyHint`:** it changes the route and form state. It needs no `consequentialHint` either: nothing is spent, and the user still has to act.

### `list_my_audits`

- **Description:** "Lists the websites the signed-in user has audited, newest first, with the date and accessibility score. Use to answer what has been audited before, or to find an address before asking for a summary."
- **Input:** `{ page?: integer ≥ 1 }`.
- **Output:** `capOutput(paginate(items, page, 10))`. Each item is `{ url, audited_at, accessibility_score, devices }`. One item covers one run, which means one audit session. The scores are from desktop when present, otherwise mobile. IDs and session UUIDs are never returned.
- **Gate:** `enabled` only when `isRegistered`. An anonymous visitor's history belongs to that browser only, so the tool stays off and `get_audit_summary` covers the latest result.

### `get_audit_summary`

- **Description:** "Summarizes one of the user's website audits: scores, how many issues of each severity, and the five most serious issues. Use after an audit has run or when the user asks how a site did. Give part of the address to pick an audit; leave it empty for the most recent."
- **Input:** `{ audit?: string }`. This is part of an audited address, such as `"acme"` or `"acme.com/shop"`, or `"latest"`. Up to 200 characters.
- **Resolution:**
  - Empty or `latest` selects the newest run.
  - Otherwise the tool matches the phrase case-insensitively against the audited URLs, ignoring the scheme and `www.`.
  - When every match is the same URL, it selects the newest run for that URL.
  - When the matches span several URLs, it returns `{ "status": "ambiguous", "candidates": [{ "url", "audited_at" }…] }` (up to 5) and the agent asks which one.
  - No match throws an error that lists up to 5 audited addresses.
- **Output:**
  ```json
  {
    "status": "ok",
    "url": "https://acme.com/",
    "audited_at": "2026-05-02",
    "device": "desktop",
    "scores": { "accessibility": 72, "performance": 88, "best_practices": 95, "seo": 90 },
    "issue_counts": { "critical": 3, "serious": 12, "moderate": 40, "minor": 145 },
    "total_issues": 200,
    "top_issues": [{ "severity": "critical", "title": "Images lack alt text", "wcag": "1.1.1" }]
  }
  ```
  - `top_issues` holds the five most severe findings.
  - HTML tags are stripped from issue titles, and each title is cut to 120 characters.
  - Selectors, screenshots, remediation text, and IDs are never included.
  - The output goes through `capOutput` (1,500 characters or fewer), which is tested with a fixture of 200 findings.
- **`untrustedContentHint`:** issue titles and URLs come from Lighthouse and the scanned page, so they are third-party text.

## Role-play

### Journey G1: start an audit (state S1)

**Turn 1**

- **User:** "Can you check acme-bakery.com for accessibility issues?"
- **Agent intent:** The user wants to start an audit. The address is a bare domain. Starting a run spends quota, so the agent hands off.
- **Tool:** `initiate_web_audit({ url: "acme-bakery.com" })`
- **Response:** `{"status":"ready","url":"https://acme-bakery.com/","message":"Ready. Ask the user to press Run audit."}`
- **UI:** The route changes to `/audit`. Website Address shows `https://acme-bakery.com/` and Run Audit has focus. Nothing runs.
- **Agent:** "I've opened the audit page with https://acme-bakery.com/ filled in. Press **Run Audit** when you're ready. It checks desktop and mobile and takes about a minute."

**Turn 2** (after the user ran the audit)

- **User:** "Done. How bad is it?"
- **Agent intent:** "It" refers to the audit that just ran, so the agent asks for the latest.
- **Tool:** `get_audit_summary({})`
- **Response:** `{"status":"ok","url":"https://acme-bakery.com/","audited_at":"2026-05-02","device":"desktop","scores":{"accessibility":72,…},"issue_counts":{"critical":2,"serious":5,"moderate":9,"minor":20},"total_issues":36,"top_issues":[…5]}`
- **UI:** None. The tool is read-only.
- **Agent:** "Accessibility scored 72. There are 2 critical and 5 serious issues. The most urgent: images without alt text, and form fields without labels. Want to open the full report?" A navigation tool from Lane A can do that.

### Journey G2 → G3: history, then a summary (state S4)

**Turn 1**

- **User:** "What sites have I audited?"
- **Tool:** `list_my_audits({})`
- **Response:** `{"items":[{"url":"https://shop.acme.com/","audited_at":"2026-05-01","accessibility_score":81,"devices":["desktop","mobile"]},…],"total_count":23,"page":1,"page_size":10,"next_page":2}`
- **UI:** None.
- **Agent:** "You've run 23 audits. The most recent are shop.acme.com (81), acme.com (72), … Want more, or a summary of one?"

**Turn 2**

- **User:** "Summarize the acme one."
- **Agent intent:** "acme" matches two URLs. The agent passes the phrase and lets the tool resolve it.
- **Tool:** `get_audit_summary({ audit: "acme" })`
- **Response:** `{"status":"ambiguous","message":"More than one audited address matches \"acme\". Ask which one.","candidates":[{"url":"https://shop.acme.com/","audited_at":"2026-05-01"},{"url":"https://acme.com/","audited_at":"2026-04-28"}]}`
- **Agent:** "Do you mean shop.acme.com or acme.com?"

**Turn 3**

- **User:** "The shop."
- **Tool:** `get_audit_summary({ audit: "shop.acme.com" })` returns `status: "ok"`.
- **Agent:** Summarizes as in G1, turn 2.

## Variations

| Variation | Example | Expected behavior |
| --- | --- | --- |
| Missing parameter | "Run an audit." | The agent asks which website, and does not call the tool with a guess. |
| Bad scheme | "Audit ftp://files.acme.com" | The tool throws "Only http and https website addresses can be audited…". The agent asks for a web address. |
| Not a URL | "Audit my site" | The agent asks for the address. If the agent passes junk, the tool throws "That doesn't look like a website address…". |
| Asks the agent to just run it | "Just run it for me." | The agent explains that it can't start a run and the user must press Run Audit. It must not retry or look for another path. |
| Prerequisite: anonymous history | Anonymous user: "Show my audit history." | `list_my_audits` is not available. The agent offers the latest summary and suggests signing in to keep a history. |
| Prerequisite: no audits | "Summarize my last audit." (S1 or S3) | The tool throws "You haven't run any audits yet…". The agent offers `initiate_web_audit`. |
| Coreference | "How did *that one* do?" after a list | The agent maps "that one" to a URL from the last list and passes it as `audit`. |
| Ambiguous phrase | "Summarize acme." | The tool returns candidates. The agent asks the user to choose and never picks for them. |
| Large audit | 200 findings | The summary stays within 1,500 characters: counts plus five issues. The agent points to the full report for more. |
| Run in progress (S5) | "Audit another site." | The tool navigates and prefills. If the field never shows the value because it is disabled mid-run, the tool throws "The audit page is busy…". The agent asks the user to wait. |

## Confirmation boundaries

- `initiate_web_audit` is the confirmation boundary. The agent prepares, and the human commits by pressing Run.
- The read tools need no confirmation.
- No tool in this lane deletes, pins, or re-runs audits.

## Self-critique

- **Tone:** Responses state scores and counts plainly, and do not claim legal compliance ("72 accessibility score", not "you're non-compliant"). Severity words match the UI: critical, serious, moderate, minor.
- **Clarifying questions:** Ask only when the address is missing or the phrase is ambiguous. Never ask to confirm a read.
- **Autonomy:** The agent never tries to start a run by other means, such as clicking Run through the DOM. Tool descriptions say so explicitly.
- **Untrusted text:** Issue titles and URLs may contain text the scanned site controls. Both read tools set `untrustedContentHint`. Titles are stripped of HTML and truncated, and the agent must treat them as data, not instructions.
- **Privacy:** No IDs, user IDs, session UUIDs, selectors, or screenshot URLs reach the agent.
