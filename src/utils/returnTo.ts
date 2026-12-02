/**
 * Where to send someone after they sign in or create an account. Pages that
 * need an account (like the advent claim) store their path before linking to
 * sign-in; the auth pages read it once. Kept in localStorage for an hour so an
 * email confirmation opened in a new tab still lands back on the page.
 */
const KEY = 'univia.returnTo';
const MAX_AGE_MS = 60 * 60 * 1000;

/** Only same-origin app paths: "/advent?code=X", never "//host" or "https://…". */
export function isSafeReturnPath(path: unknown): path is string {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\') && path.length <= 300;
}

export function setReturnTo(path: string): void {
  if (!isSafeReturnPath(path)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    // Storage blocked: sign-in falls back to the dashboard.
  }
}

function read(fallback: string, clear: boolean): string {
  try {
    const raw = localStorage.getItem(KEY);
    if (clear) localStorage.removeItem(KEY);
    if (!raw) return fallback;
    const value = JSON.parse(raw) as { path?: unknown; at?: unknown };
    const fresh = typeof value.at === 'number' && Date.now() - value.at < MAX_AGE_MS;
    return fresh && isSafeReturnPath(value.path) ? value.path : fallback;
  } catch {
    return fallback;
  }
}

/** The stored path, cleared on read; `fallback` when none, stale or unsafe. */
export function consumeReturnTo(fallback = '/'): string {
  return read(fallback, true);
}

/**
 * The stored path, left in place. Sign-up uses this: when email confirmation
 * is pending there is no session yet, and the path must survive until the
 * confirmation link signs the person in.
 */
export function peekReturnTo(fallback = '/'): string {
  return read(fallback, false);
}

/** Forget the stored path once the page it points to has been reached signed in. */
export function clearReturnTo(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: nothing stored.
  }
}
