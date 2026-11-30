# StatusPanel

**Intent:** One layout for full-page status screens: illustration, eyebrow, `h1` title, description, actions. Used by the 404 page and the route error boundary so they look the same.

**Usage**

```tsx
<PageCanvas>
  <StatusPanel
    variant="not-found"
    eyebrow="Error 404"
    title="This page wandered off"
    description="…"
    actions={<><ArrowButton …>Go to dashboard</ArrowButton><Button variant="outlined" …>Visit Help Center</Button></>}
  />
</PageCanvas>
```

**Layout:** Centered column, max 560px, vertically centered in the page area. Actions stack full width under `sm` (48px mobile control height from the theme) and sit side by side above it.

**Accessibility:** Renders a `<section>` labelled by its `h1`. `focusOnMount` moves focus to the title (tabIndex -1) when the panel replaces content the user was on, so screen readers announce the change.

**Changelog**
- 2026-11-29: Created.
