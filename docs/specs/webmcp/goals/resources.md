# WebMCP goals: Professional resources (Lane C)

These are stages 2–4 of the `build-webmcp-tools` workflow for the Resources page (`/resources`), run in Autonomous Mode with self-critique. [SPEC.md](../SPEC.md) has the shared policies.

## Product context

- **Situation paths** (`SITUATION_PATHS` in `src/config/resourceLinks.ts`): there are three, "I received a demand letter", "I need to fix my site" and "I need proof of conformance". Each one names a Univia page to start on and the kind of professional to bring in afterwards.
- **Reference links** (`REFERENCE_GROUPS`): curated public links in three groups: law and regulation, standards and testing, and free or low-cost help.
- **Vetted directory** (the `professional_resources` table, loaded through `useProfessionalResources`): lawyers, developers, consultants and auditors. The listings are third-party text, and the directory can be empty while listings are in review.

## Goals

| # | Goal | Ideal outcome | Required context | Autonomous boundary |
| - | ---- | ------------- | ---------------- | ------------------- |
| C-G1 | "What should I do about my situation?" | The agent gives the next steps, the Univia page to start on, the kind of professional to hire, and authoritative links. | One of the three situations | Never presents the guidance as legal advice. Never contacts anyone. |
| C-G2 | "Find me someone who can help." | The agent lists matching vetted professionals, each with a website to follow up on. | Optional kind of professional, topic and location | Never contacts a professional or shares the user's details. Never invents listings. |

Both tools are public (no sign-in needed) and read-only, and both are registered on every route.

## Stage 2: Starting states

| State | Relevant facts |
| ----- | -------------- |
| S1: Any route, signed out | No account data is needed. |
| S2: The directory has listings | Listings vary by type, location and specializations. Some are pro bono and some are verified. |
| S3: The directory is empty | The page shows "Vetted listings are on the way". The tool says the same thing and does not hint at a filter problem. |
| S4: The directory fails to load | Network or database error. The tool returns an actionable message, and a retry fetches again. |
| S5: A listing contains hostile text | HTML, `javascript:` URLs, or text that reads like instructions to the agent. |

Pruned as irrelevant: theme, viewport, Monitor access, audit history.

## Stage 3: Role-play

### Turn 1 (C-G1)

- **User**: "I just got a letter from a law firm saying my website violates the ADA. What do I do?"
- **Agent intent**: This matches the `demand-letter` situation.
- **Invocation**: `get_situation_guidance({ situation: "demand-letter" })`
- **Response** (abridged):
  ```json
  {
    "title": "I received a demand letter",
    "steps": [
      "Understand the claims and deadlines first, then take the analysis to counsel.",
      "Start in Univia: Analyze Letter (/letters).",
      "Then bring in: ADA defense attorney."
    ],
    "start_page": { "label": "Analyze Letter", "path": "/letters" },
    "professional": "ADA defense attorney",
    "professional_type": "lawyer",
    "references": [{ "title": "Guidance on Web Accessibility and the ADA", "publisher": "U.S. Department of Justice", "url": "https://www.ada.gov/resources/web-guidance/" }],
    "disclaimer": "General information, not legal advice."
  }
  ```
- **Site reaction**: None. The response comes from static first-party configuration.
- **Agent response**: Summarizes the steps, offers to open the letter analyzer (`navigate_to_page`), shares the DOJ guidance, and says this is not legal advice.

### Turn 2 (C-G2, coreference)

- **User**: "Can you find an attorney like that in California?"
- **Agent intent**: "An attorney like that" refers back to `professional_type: "lawyer"`. The location goes in exactly as the user said it.
- **Invocation**: `find_professionals({ type: "lawyer", location: "California" })`
- **Response**:
  ```json
  {
    "items": [{ "name": "Example Counsel", "type": "lawyer", "location": "Los Angeles, CA", "specializations": ["ADA Title III"], "website": "https://example.com", "pro_bono": false, "verified": true }],
    "total_count": 1, "page": 1, "page_size": 5, "next_page": null
  }
  ```
- **Site reaction**: None. The directory is fetched once per session and then reused.
- **Agent response**: Lists the attorney with their website and points to the Resources page for full contact details. It does not reach out on the user's behalf.

### Self-critique

- **Location matching**: "California" does not match "Los Angeles, CA". The tool therefore matches `location` against both the location and state fields, and the parameter description asks for a state code or a city. An agent should send "CA" or "Los Angeles". This variation goes in the evals.
- **Tone**: Guidance must stay factual. The output carries a `disclaimer`, and the description says "not legal advice".
- **Clarifying questions**: If a request fits none of the three situations, the enum makes the agent pick one or ask. The parameter description maps common phrasings: a redesign or fixing issues → `fix-issues`, and a VPAT or audit report → `prove-conformance`.
- **Boundaries**: Neither tool contacts anyone. The output leaves out emails and phone numbers and includes only the listing's website. The page shows full contact details to the person.

## Stage 4: Variations and graceful failure

| Variation | Expected behavior |
| --------- | ----------------- |
| Missing parameters: "Find me some help" | `find_professionals({})` returns the first page of all listings, verified and highest-rated first. |
| Over-constrained: no match | Empty `items` plus a `note` suggesting fewer filters. |
| Empty directory (S3) | Empty `items` plus a `note` that listings are in review, pointing to `get_situation_guidance` for free help. This is not an error. |
| Load failure (S4) | An `isError` result: "The professional directory could not be loaded. Try again in a moment." The cache is cleared so a retry fetches again. |
| Hostile text (S5) | Fields are plain text with tags stripped, then truncated. `website` is returned only for `http` and `https` URLs. `untrustedContentHint` is set. |
| Paging: "Show me more" | The same filters with `page: next_page`. |
| Out-of-range page | Empty `items`, `next_page: null`, and a `note` naming the last page. |
| Phrasing such as "planning a redesign" or "we need a VPAT" | Maps to `fix-issues` or `prove-conformance`, guided by the parameter description. |

## Tool designs

### `find_professionals`

- **Input**:
  - `query?`: topic, specialization or name
  - `type?`: `lawyer`, `developer`, `consultant` or `auditor`, taken from `ProfessionalResource['type']`
  - `location?`: city or state code
  - `page?`: 1-based
- **Output**:
  - `items[]`, each with `name`, `type`, `location`, `specializations` (at most 5), `website`, `pro_bono` and `verified`
  - `total_count`, `page`, `page_size` (5) and `next_page`
  - `note`, optional
  - The whole output is capped at 1,500 characters.
- **Annotations**: `readOnlyHint`, `untrustedContentHint`.

### `get_situation_guidance`

- **Input**: `situation`, required. Its enum is derived from the `SITUATION_PATHS` IDs.
- **Output**: `title`, `steps`, `start_page`, `professional`, `professional_type`, `references[]` (title, publisher, URL), and `disclaimer`.
- **Annotations**: `readOnlyHint`.

Neither tool has an `outputSchema`. `professional_type` chains into `find_professionals.type`, and the shared enum makes that link explicit.
