/** Maximum characters a tool may return to an agent (see docs/specs/webmcp/SPEC.md). */
export const MAX_OUTPUT_CHARS = 1500;

/** Default page size for list tools. */
export const DEFAULT_PAGE_SIZE = 10;

export interface Page<T> {
  items: T[];
  total_count: number;
  page: number;
  page_size: number;
  /** The next page number, or `null` on the last page. */
  next_page: number | null;
}

/**
 * Slices `items` into one page. `page` is 1-based; values below 1 or
 * non-integers are clamped. A page past the end returns no items.
 */
export function paginate<T>(items: readonly T[], page = 1, pageSize = DEFAULT_PAGE_SIZE): Page<T> {
  const size = Math.max(1, Math.floor(pageSize));
  const current = Math.max(1, Math.floor(page));
  const start = (current - 1) * size;
  const slice = items.slice(start, start + size);
  return {
    items: slice,
    total_count: items.length,
    page: current,
    page_size: size,
    next_page: start + size < items.length ? current + 1 : null,
  };
}

/** Cuts `text` to at most `max` characters, ending with an ellipsis when cut. */
export function truncate(text: string, max: number): string {
  if (max <= 0) return '';
  if (text.length <= max) return text;
  if (max === 1) return '…';
  return `${text.slice(0, max - 1)}…`;
}

/** Serializes a tool result as compact JSON text. */
export function jsonText(value: unknown): string {
  return JSON.stringify(value) ?? 'null';
}

function truncateStrings(value: unknown, max: number): unknown {
  if (typeof value === 'string') return truncate(value, max);
  if (Array.isArray(value)) return value.map((item) => truncateStrings(item, max));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, truncateStrings(item, max)]));
  }
  return value;
}

/**
 * Keeps a tool result within `max` characters of JSON. Shrinks in order:
 * 1. drops trailing entries of an `items` array (keeping at least one);
 * 2. shortens every string to 200, 100, 50, then 20 characters;
 * 3. replaces the result with a short notice.
 * Any shrunk result carries `truncated: true`, telling the agent to ask for a
 * smaller `page_size` or a narrower query. Pagination fields are left as-is.
 */
export function capOutput<T extends object>(value: T, max = MAX_OUTPUT_CHARS): T | (T & { truncated: true }) | { truncated: true; message: string } {
  if (jsonText(value).length <= max) return value;

  let shrunk: T & { truncated: true } = { ...value, truncated: true };
  const record = shrunk as Record<string, unknown>;
  if (Array.isArray(record.items)) {
    const items = [...record.items];
    while (items.length > 1 && jsonText({ ...shrunk, items }).length > max) items.pop();
    shrunk = { ...shrunk, items };
  }
  if (jsonText(shrunk).length <= max) return shrunk;

  for (const limit of [200, 100, 50, 20]) {
    const candidate = truncateStrings(shrunk, limit) as T & { truncated: true };
    if (jsonText(candidate).length <= max) return candidate;
  }

  return { truncated: true, message: 'The result was too large. Ask for a smaller page or a narrower query.' };
}
