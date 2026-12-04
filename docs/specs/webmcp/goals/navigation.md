# WebMCP goal: navigation and help search (Lane A)

Part of [`../SPEC.md`](../SPEC.md). This covers skill Stages 2–4 for two journeys:

1. **"Get me to X"**: the agent moves the user to a part of Univia.
2. **"Find help on Y"**: the agent finds the right Help Center material and links to it.

A third read-only tool, `get_page_context`, lets the agent find out where the user is before choosing an action.

## Stage 2: user journeys

| Phrase the user might say | Intent | Expected tool use |
| --- | --- | --- |
| "Take me to the site audit" / "I want to scan my website" | Go to the audit tool | `navigate_to_page({ destination: "audit" })` |
| "Open my letters" / "I got a demand letter" | Go to letter analysis | `navigate_to_page({ destination: "letters" })` |
| "Show my compliance checklist" | Go to the checklist | `navigate_to_page({ destination: "checklist" })` |
| "What's my action plan?" | Go to the action plan | `navigate_to_page({ destination: "action_plan" })` |
| "Open Monitor" / "How's my site doing?" | Go to Monitor | `navigate_to_page({ destination: "monitor" })` (gated) |
| "Show my accessibility statement" | Go to the Monitor statement | `navigate_to_page({ destination: "monitor_statement" })` (gated) |
| "How much does it cost?" / "plans" | Go to pricing | `navigate_to_page({ destination: "pricing" })` |
| "Log me in" | Go to sign-in | `navigate_to_page({ destination: "sign_in" })` |
| "Where am I?" / "What can I do here?" | Orient | `get_page_context()` |
| "How do I fix color contrast?" / "help with screen readers" | Find help | `search_help({ query: "color contrast" })` |
| "Help" (no topic) | Go to help | `navigate_to_page({ destination: "help" })` |

**Ambiguous phrases.**
- "Report" can mean the third-party report analyzer (`analyze_report`) or the user's own audit results (`audit`). The agent should ask, or call `get_page_context` first.
- "Statement" means `monitor_statement` only when the user has Monitor. Otherwise, the agent should use `search_help` to find accessibility-statement guidance.

## Stage 3: destination enum and gating

The destinations are human-named. Paths come from `ROUTE_PATHS` in `src/config/navigation.ts`, and the gates mirror the route guards in `src/App.tsx` and `src/components/auth/RouteGuards.tsx`, plus the Monitor rule in `navigation.ts`.

| `destination` | Path | Gate | Error when blocked |
| --- | --- | --- | --- |
| `dashboard` | `/` | Public | — |
| `resources` | `/resources` | Public | — |
| `help` | `/help` | Public | — |
| `pricing` | `/pricing` | Public | — |
| `programs` | `/programs` | Public | — |
| `sign_in` | `/signin` | Public | — |
| `audit` | `/audit` | Session (guest allowed) | "A session is still starting. Wait a moment and try again, or reload the page." |
| `letters` | `/letters` | Session (guest allowed) | Same as `audit` |
| `analyze_report` | `/analyze-report` | Session (guest allowed) | Same as `audit` |
| `checklist` | `/checklist` | Registered account | "Sign in required: … navigate to sign_in first." |
| `action_plan` | `/action-plan` | Registered account | Same as `checklist` |
| `settings` | `/settings` | Registered account | Same as `checklist` |
| `monitor` | `/monitor` | Registered and Monitor access | "Monitor isn't included in this account. Navigate to pricing to compare plans." |
| `monitor_statement` | `/monitor/statement` | Registered and Monitor access | Same as `monitor` |
| `monitor_record` | `/monitor/record` | Registered and Monitor access | Same as `monitor` |

**Never exposed:**
- `/admin/*`
- auth routes other than sign-in: sign-up, forgot and reset password, and the auth callback
- token or ID routes such as `/verify/record/:id`, `/shared/letter` and `/unsubscribe`, which need a link the agent doesn't have
- `/advent` and `/pattern-library`

**How the gates are checked:**
- Gates are evaluated from `useAuth()` and `useMonitorNavAccess()` when the tool runs.
- `navigate_to_page` stays registered for everyone, because most destinations are public. Gated destinations throw an actionable `toolError` instead of silently redirecting.
- Monitor access is only `true` after the server confirms it. Until then the gate fails closed, so the error tells the agent to retry if the user believes they have Monitor.

## Stage 4: alternatives considered

1. **A free-text `path` parameter, e.g. `navigate({ path: "/audit" })`.** Rejected.
   - The agent would have to know internal URLs.
   - It could reach admin and auth routes.
   - Gating would need path parsing.
   - An enum is self-describing and rejects invalid targets at the schema level.
2. **One tool per page, e.g. `open_audit_page` and `open_pricing_page`.** Rejected.
   - It would add about 15 near-identical tools to every page's tool list, wasting context and diluting selection.
   - Per-destination gating fits naturally into one tool.
3. **A `query` parameter on `navigate_to_page`** (the plan sketched `{ destination, query? }`). **Deferred.**
   - None of the destinations read a search query today. `AccessibilityAudit` only reads `tab` and `page`, and `HelpCenter` reads no parameters.
   - A parameter that does nothing would mislead the agent.
   - Help topics go through `search_help`, and starting an audit is Lane B's `initiate_web_audit`.
   - Add `query` when a destination actually consumes one.
4. **Folding help search into `get_page_context`.** Rejected. These are different intents: orienting ("where am I") versus searching ("how do I"). A combined tool would give a muddier description and weaker selection.

## Contracts

### `navigate_to_page`

- **Description:** "Take the user to a page in Univia, for example the site audit, letter analysis, checklist, Monitor, help or pricing. Resolves after the page has changed. Some pages need a signed-in account or a Monitor plan; if so, the error says what to do next."
- **Input:** `{ destination: enum (see table) }`. Required. No extra properties.
- **Output:** `{ path, title }` for the page that is now showing.
- **Errors (`toolError`):**
  - unknown destination
  - sign-in required
  - Monitor not included
  - navigation didn't complete within 5 s
  - aborted
- **Annotations:** none. It changes what the user sees, so it isn't read-only. There is no `outputSchema`.

### `get_page_context`

- **Description:** "Describe the page the user is on: its title, path, what they can do there, and which destinations they can navigate to now."
- **Input:** none.
- **Output:** `{ path, title, actions: string[], available_destinations: string[] }`.
  - `available_destinations` already has the user's gates applied.
  - Unknown paths return the title `"Univia"` and generic actions.
- **Annotations:** `readOnlyHint: true`.

### `search_help`

- **Description:** "Search Univia's Help Center (guides, featured articles, tips and common topics) for a question or keyword. Returns ranked matches, each with a title, short snippet and link."
- **Input:**
  - `{ query: string }`, required, at least 2 characters
  - `page?: integer ≥ 1`
  - `page_size?: integer 1–10`
- **Output:** `paginate(...)` wrapped in `capOutput`. Each item is `{ title, snippet, link, kind }`.
  - With no matches: `items: []`, `total_count: 0`, and a `suggestion` pointing to broader terms or `navigate_to_page({ destination: "help" })`.
- **Ranking:** case-insensitive.
  - Score: exact title match > title starts with the query > title contains the query > description contains the query. Every query word that appears adds to the score.
  - Ties are broken by source order.
- **Annotations:** `readOnlyHint: true`.

**Deep-link limitation.** The Help Center has no per-article anchors or routes yet; its click handlers are placeholders. Links therefore point to the closest real route:

| Help category | Link |
| --- | --- |
| demand letters | `/letters` |
| running audits, quick audit | `/audit` |
| compliance | `/checklist` (registered) |
| remediation (fixing issues) | `/action-plan` (registered) |
| tools & resources | `/resources` |
| everything else (featured articles, tips, topics) | `/help` |

Replace these with article deep links once the Help Center supports them.

## Evals

See [`navigation.evals.json`](./navigation.evals.json).
