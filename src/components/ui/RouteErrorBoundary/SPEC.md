# RouteErrorBoundary

**Intent:** A render error or a failed lazy-route download used to leave a blank page. The boundary shows a recoverable message instead.

**Usage**

- `App.tsx` wraps the in-shell routes in `LocationErrorBoundary` (header and footer stay; the error clears on any navigation, keyed on `location.key` so query and hash changes count).
- A second `RouteErrorBoundary` wraps the whole router as a last resort for the standalone auth pages and the shell itself.

**Behavior**

| Error | Screen | Primary action |
| --- | --- | --- |
| Lazy chunk missing (`isChunkLoadError`: Chrome, Safari, Firefox messages) | "Univia was just updated" (`update` variant) | Reload page |
| Anything else | "This screen hit a snag" (`error` variant) | Try again (re-renders the subtree) |

Both offer "Go to dashboard" as a plain `href="/"`, since the router may be what failed. Stack traces show only in dev builds.

**Accessibility:** The fallback title receives focus on mount.

**Limits:** Error boundaries do not catch errors in event handlers or async code; pages keep their own `Alert`s for failed requests.

**Changelog**
- 2026-11-29: Created.
- 2026-11-29: Reset on `location.key` instead of pathname; title keeps a `:focus-visible` ring.
