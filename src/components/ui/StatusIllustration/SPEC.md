# StatusIllustration

**Intent:** Decorative, on-brand animation for full-page status screens (404, route error, app updated). Reuses the dashboard score dial as the motif so the screens read as part of the instrument panel, not a stock illustration.

**Usage**

```tsx
<StatusIllustration variant="not-found" />   // warning arc sweeps, magnifier wanders
<StatusIllustration variant="error" />       // error arc, dial jitters, sparks flicker
<StatusIllustration variant="update" />      // success arc spins around a refresh glyph
```

**Architecture:** Inline SVG (240×200 viewBox) with CSS keyframes from `@mui/material/styles`. Colors come from theme CSS variables (`--mui-palette-*`), so light/dark need no branching. No Lottie or animation runtime: zero added dependencies, ~3 KB of source.

**Accessibility:** `aria-hidden="true"` and `focusable="false"`; the meaning lives in the surrounding heading and copy. Under `prefers-reduced-motion: reduce` every animation is removed and the static frame stays readable.

**Performance:** Only `transform` and `opacity` animate. Nothing runs in JS.

**Changelog**
- 2026-11-29: Created.
