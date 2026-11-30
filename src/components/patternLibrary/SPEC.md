# SPEC: Pattern Library refresh

**Route:** `/pattern-library` (public)
**Status:** Implemented

## Problem

The page drifted from the product:

- It showed `package.json` version 1.2.0 while releases are on v1.14.x (tags are the version source; see `scripts/releaseVersion.ts`). "Last updated" was today's date on every load.
- It documented retired patterns (GlassCard, StatCard, shadow elevations, a made-up toolbar) and missed shipped ones (solid red destructive buttons, 16px control radius, 48px phone buttons, Monitor tables and status rows, SectionHeader).
- One 958-line file, one long scroll, no way to jump to a component.

## Decisions

1. **Version** uses the same source as the footer: `normalizeAppVersion(import.meta.env.VITE_APP_VERSION, packageJson.version)`. The fake "Last updated" date is removed.
2. **Navigation**: a searchable index built from one catalog (`patternCatalog.ts`).
   - `md` and up: sticky left column (`top: 88px`, the fixed header offset used elsewhere), scrolls on its own when taller than the viewport.
   - Below `md`: the same index inside a native `<details>` disclosure above the content; picking a link closes it.
   - Links are plain `#id` anchors, so every pattern is deep-linkable and Cmd/Ctrl+click works. The current section is marked `aria-current="location"` via an IntersectionObserver scroll spy (no scroll listeners).
   - Search filters by title, group and keywords; the match count is announced with `aria-live="polite"`.
3. **Taxonomy**: Foundations, Surfaces, Actions, Forms, Status and feedback, Data display, Monitor, Usage. Atomic-design labels are dropped: they did not help anyone find a component.
4. **Examples render the real components** with no style overrides. Monitor rows render the shipped `RunHistoryTable`, `PageRow` and `IssueRow` with fixture data and no-op handlers; nothing calls Supabase.
5. **Removed**: GlassCard, StatCard (no call sites in the app), shadow elevation swatches (the refreshed surfaces use none), toolbar mock.

## Files

| File | Role |
|---|---|
| `patternCatalog.ts` | Groups, entries, `filterCatalog()` (pure, unit tested) |
| `PatternIndex/PatternIndex.tsx` | Search + grouped anchor list |
| `PatternIndex/useActiveEntry.ts` | Scroll spy hook |
| `PatternSection/PatternSection.tsx` | Group wrapper (`section` + `h2`) |
| `PatternEntry/PatternEntry.tsx` | One pattern (`article` + `h3`, anchor target) |
| `sections/*.tsx` | One file per group |

## Accessibility

- Heading order: `h1` page, `h2` group, `h3` pattern.
- Index is a `nav` with `aria-label`; search input has a visible label.
- Anchor targets use `scroll-margin-top` so the fixed header never covers the heading.
- No horizontal page scroll at 375px; wide Monitor tables scroll inside their own container as in the app.
