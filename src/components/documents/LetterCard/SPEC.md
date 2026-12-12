# LetterCard

**Intent:** One uploaded demand letter in the "Your Demand Letters" grid: file name, status / urgency / deadline pills, a model chip, extracted meta, and the AI summary clamped to three lines with an expand toggle. Replaces the inline card markup that lived in `DemandLetters.tsx`.

**Usage**

```tsx
<LetterCard letter={letter} reveal={index} onView={setViewingLetter} />
```

Sibling `letterStatus.ts` exports `getStatusPill`, `getRiskTone`, `getDeadlineTone`, `getDaysUntilDeadline` for callers that need the same mappings.

**Architecture:** Composes `BezelCard` (`interactive`, `component="article"`). Status renders as a tonal `TonePill` with a dot: pending → warning, reviewed → info, responded → neutral, resolved → success; missing or unknown statuses read as Pending. Urgency is a tonal `TonePill` (critical → error, high → warning, medium → info, low → success, unknown → neutral); the deadline pill (30 days or less) is error at 7 days or less, otherwise warning, with a clock icon. Local `expanded` state only. Share opens `ShareLetterDialog` (see `docs/specs/letter-sharing/SPEC.md`). View calls the required `onView` prop; `DemandLetters` opens `LetterViewerDialog` with it (original uploaded document).

**Accessibility:** Article labelled by file name; meta rendered as a `<dl>`; the summary toggle exposes `aria-expanded` and `aria-controls`. Chips always carry text; color is never the only signal. Amounts and dates use tabular numerals.

**Changelog**
- 2026-10-29 — Created.
- 2026-11-01 — Share button opens ShareLetterDialog.
- 2026-12-11 — Status badge uses TonePill tones with sentence-case labels instead of a saturated MUI Chip (#103). `getStatusColor` replaced by `getStatusPill`.
- 2026-12-12 — Urgency and deadline chips also use TonePill (Eric's call). `getRiskColor` replaced by `getRiskTone` and `getDeadlineTone`.
- 2026-12-11 — `onView` is required so View can never render without a handler (#106); spec no longer calls View a placeholder.
