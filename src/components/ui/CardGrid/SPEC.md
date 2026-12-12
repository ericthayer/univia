# CardGrid

**Intent:** One layout primitive for every grid of cards. Before it, each page wrote its own `repeat(auto-fill, …)` or viewport breakpoints, and grids ended in a lone card on its own row (3 cards in 2 columns, 4 in 3) with cells that did not stretch the card inside to the row height.

**Usage**

```tsx
<CardGrid track="lg">
  {letters.map((letter) => <LetterCard key={letter.id} letter={letter} />)}
</CardGrid>

<CardGrid component="div" track="sm" maxColumns={4} sx={{ mb: 4 }}>
  <MetricTile … />
</CardGrid>
```

| Prop | Default | |
| --- | --- | --- |
| `track` | `md` | Narrowest a card may get before a column drops. `cardGridTokens.track`: `xs` 9rem (tiles that pair on phones), `sm` 15rem, `md` 18rem, `lg` 22rem. |
| `maxColumns` | `3` | 1 to 4. |
| `gap` | `3` | Theme spacing units. |
| `component` | `ul` | `ul` wraps each child in an `li`; `div` for skeletons and tiles that are not a list. |
| `sx` | | Outer container (margins, placement). |
| `itemSx` | | Every cell around a card, e.g. a `:focus-within` edge. |

**Layout rules**

1. **Container, not viewport.** The wrapper is a named `inline-size` container (`card-grid`). A column is added at each width where one more `track` fits: `columns × track + (columns − 1) × gap`. Browsers without container queries get the same steps as `@media` queries offset by the page gutters (`fallbackGutterRem`).
2. **Balanced columns.** `balancedColumns(count, fit)` drops a column when that removes a lone last card (4 cards: 2 × 2, not 3 + 1) or splits the cards evenly (6 cards in room for 4: 3 × 2). A short last row is kept only when it is at least half full.
3. **The last row fills.** The grid has 12 base tracks. Cards span `12 / columns`; a short last row of `r` cards spans `12 / r` each, so 5 cards in 3 columns end in two halves. This is why columns top out at 4.
4. **Equal height per row.** Each cell is a flex column and its card is `flex: 1`, so `BezelCard`'s shell and core stretch and `mt: 'auto'` footers line up.

Pure layout math lives in `cardGridLayout.ts` (unit tested). No `:has()` (jsdom's selector engine throws on it).

**Accessibility:** `ul`/`li` keep list semantics and the count for screen readers. Pass `aria-label` or `aria-labelledby` when the grid has no section heading of its own. Order in the DOM equals visual order; nothing is reordered.

**Changelog**
- 2026-12-12 — Created. Adopted by Analyze Letter, Professional Resources, Help Center, Pricing, Dashboard, Programs, Monitor, Action Plan Builder, Checklists and User Management.
