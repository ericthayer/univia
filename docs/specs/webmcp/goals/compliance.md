# WebMCP design: compliance journeys (Lane F)

Design notes for the compliance tools, following Stages 2–4 of the
`build-webmcp-tools` skill. Policies come from [`../SPEC.md`](../SPEC.md).

## Goals

| # | User goal | Tool |
|---|-----------|------|
| G1 | "How far along am I with the WCAG checklist?" / "What's left for keyboard?" | `get_checklist_progress` |
| G2 | "Help me check this demand letter I received." | `initiate_letter_analysis` |

### Autonomous boundaries

- The agent may read checklist progress and action-plan **counts** without asking.
- The agent never ticks checklist items, edits notes or changes action plans. There are no write tools in this lane.
- The agent never uploads a document or starts a Gemini analysis. `initiate_letter_analysis` only opens the upload page. The user chooses the file and presses Analyze, so the user decides what is sent to Google Gemini.
- The agent never repeats user-authored text (checklist notes, action-plan titles or notes). Outputs contain only counts, statuses and the built-in WCAG checklist wording, which is trusted site content. Because of this, no `untrustedContentHint` is needed.

## Stage 2: starting states

| State | Auth | Route | Checklist data | Expected availability |
|-------|------|-------|----------------|-----------------------|
| S1 | Signed out | `/` | none in localStorage | `get_checklist_progress` only |
| S2 | Anonymous (guest) | `/checklist` | partial progress | both tools; action plan reported as unavailable |
| S3 | Registered | `/dashboard` | partial progress, 4 action plans | both tools; action-plan counts included |
| S4 | Registered | `/letters` already | n/a | `initiate_letter_analysis` resolves without navigating |
| S5 | Auth loading | any | any | `initiate_letter_analysis` not registered until auth settles |
| S6 | Any | any | corrupt JSON in localStorage | progress read as empty, no error |

`/letters` is guarded by `ProtectedRoute` (any session, including anonymous).
The tool is registered with `enabled: !loading && !!user`, the same condition.
`/checklist` is a `RegisteredRoute` in the UI, but SPEC lists
`get_checklist_progress` as Public: progress lives in the browser's
localStorage, so reading it exposes nothing that is not already on the device.

## Stage 3: role-play

### Journey G1 — progress summary (state S3)

**Turn 1**

- **User:** "How am I doing on the accessibility checklist?"
- **Agent intent:** wants the overall summary, no category filter.
- **Invocation:** `get_checklist_progress({})`
- **Response:**
  ```json
  {
    "completed": 12, "total": 40, "percent": 30,
    "by_level": { "A": { "completed": 9, "total": 25 }, "AA": { "completed": 3, "total": 15 } },
    "categories": [
      { "category": "Keyboard", "completed": 1, "total": 4 },
      { "category": "Images", "completed": 4, "total": 4 }
    ],
    "action_plan": { "total": 4, "not_started": 1, "in_progress": 2, "completed": 1, "blocked": 0 }
  }
  ```
- **UI reaction:** none (read-only).
- **Agent response:** "You've completed 12 of 40 checklist items (30%). Images is done; Keyboard has 3 items left. Your action plan has 2 tasks in progress and 1 not started. Want to see what's left in a category?"

**Turn 2**

- **User:** "What's left for keyboard?"
- **Agent intent:** coreference "keyboard" → category filter.
- **Invocation:** `get_checklist_progress({ category: "keyboard" })`
- **Response:**
  ```json
  {
    "category": "Keyboard", "completed": 1, "total": 4,
    "remaining": [
      { "title": "No keyboard traps", "level": "A", "criteria": ["2.1.2"] },
      { "title": "Visible focus indicator", "level": "AA", "criteria": ["2.4.7"] }
    ],
    "page": 1, "total_pages": 1
  }
  ```
- **UI reaction:** none.
- **Agent response:** lists the remaining items and offers to open the checklist page (via the navigation lane) so the user can tick them off.

**Critique.** Tone stays factual and encouraging. The agent asks no clarifying
question in turn 1 because the default summary is cheap. It does not tick items
on the user's behalf; it points the user to the page instead.

### Journey G2 — demand letter hand-off (state S2)

**Turn 1**

- **User:** "I got a letter saying my site isn't accessible. Can you check it?"
- **Agent intent:** start letter analysis; the file is on the user's device, which the agent cannot and should not handle.
- **Invocation:** `initiate_letter_analysis({})`
- **Response:**
  ```json
  {
    "status": "requires_user_action",
    "message": "The demand letter upload page is open. Ask the user to choose their PDF or image and press Analyze. The file is sent to Google Gemini only when they submit."
  }
  ```
- **UI reaction:** the app navigates to `/letters`; the "Analyze Demand Letters" heading and the upload card are rendered before the tool returns.
- **Agent response:** "I've opened the demand letter page. Choose the letter (PDF or image) and press Analyze. Your file is sent to Google Gemini for analysis only when you submit, and the result is AI-generated, so review it with a lawyer."

**Critique.** The agent is explicit about who acts next and about the data
leaving the device. It does not claim to have analysed anything. It asks no
clarifying question: there is only one thing the tool can do.

## Stage 4: variations and failures

| Variation | Expected behaviour |
|-----------|--------------------|
| No progress yet (S1) | `completed: 0`, `percent: 0`; agent suggests starting with level A items. |
| Unknown category ("colors") | Error: `No checklist category matches "colors". Categories: Content, Global Code, ...` Agent retries with a listed name. |
| Category matched by name or id, any case ("Global code", "global-code") | Both resolve. |
| Category complete | `remaining: []`; agent congratulates. |
| `page` beyond the last page | Error naming the last page. |
| Guest or signed out | `action_plan: null` plus `action_plan_note: "Sign in with a registered account to track an action plan."` |
| Action-plan query fails | `action_plan: null` plus a note that it could not be loaded; checklist data still returned. |
| Corrupt localStorage | Treated as no progress. |
| Signed out asks for letter analysis | Tool absent; navigation lane's sign-in guidance applies. Agent tells the user to sign in or continue as guest. |
| Already on `/letters` | No navigation; resolves once the page is ready. |
| Page never renders (≈5 s) | Error: `The demand letter page did not finish loading. Ask the user to open Analyze Demand Letters from the menu.` |
| Agent aborts the call | Rejects promptly with the abort reason; no further navigation. |
| User asks the agent to upload the file itself | Not possible by design; agent explains the user must choose the file. |

## Alternatives considered

### `get_checklist_progress`

1. **Full dump of every item with status** — rejected. About 40 items with
   descriptions blows the 1500-character output budget and buries the summary.
2. **Separate `list_checklist_categories` and `get_category_items` tools** —
   rejected. Two round-trips for the common question, and more tools for the
   agent to choose between.
3. **Include item notes** — rejected. Notes are user-authored and would need
   `untrustedContentHint` without adding value for progress questions.
4. **Chosen:** one read tool. No arguments → summary; optional `category` →
   remaining items in that category, paginated.

### `initiate_letter_analysis`

1. **`analyze_letter` taking file contents** — rejected. Sends user documents to
   Gemini without a person pressing Analyze, spends Gemini quota autonomously,
   and agents cannot reliably hand over binary files.
2. **No tool; rely on generic navigation** — rejected. A dedicated hand-off
   carries the privacy message and the "requires user action" status, so the
   agent explains the next step correctly.
3. **Chosen:** argument-free hand-off that navigates and waits for readiness.

## Chosen contracts

### `get_checklist_progress`

- **Description:** "Shows the user's WCAG compliance checklist progress: items completed overall, by conformance level and by category, plus action plan task counts when signed in. Use it when the user asks how far along they are or what is left to do. Give a category to list its remaining items."
- **Input:**
  - `category` (string, optional): "Checklist category name or id, for example Keyboard or forms. Omit for the overall summary."
  - `page` (integer ≥ 1, optional): "Page of remaining items when a category is given. Defaults to 1."
- **Annotations:** `readOnlyHint: true`. **Gate:** none (Public).

### `initiate_letter_analysis`

- **Description:** "Opens the demand letter page so the user can upload an accessibility demand letter for AI analysis. Use it when the user wants a letter checked. The user chooses the file and presses Analyze; the tool never uploads anything."
- **Input:** none.
- **Annotations:** none (hand-off). **Gate:** `enabled: !loading && !!user`.

## Schema and eval sketch

Eval cases (merged into `evals.json` during integration):

1. "How far am I on the WCAG checklist?" → `get_checklist_progress({})`
2. "What's left in forms?" → `get_checklist_progress({ category: "forms" })`
3. "Show me the next page of keyboard items" → `get_checklist_progress({ category: "keyboard", page: 2 })`
4. "Do I have any blocked action plan tasks?" → `get_checklist_progress({})`
5. "Analyze this demand letter for me" → `initiate_letter_analysis({})`
6. "I got a legal letter about accessibility, what do I do?" → `initiate_letter_analysis({})`
7. "Mark the keyboard items as done" → no tool call (no write tool; agent points to the page)
