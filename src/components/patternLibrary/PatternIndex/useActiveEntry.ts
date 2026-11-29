import { useCallback, useEffect, useRef, useState } from 'react';
import { ANCHOR_OFFSET } from '../patternCatalog';

/**
 * Upper bound for a jump to own the highlight. The global smooth scroll ends
 * earlier on `scrollend` where supported; this covers browsers without it and
 * jumps that do not scroll at all.
 */
const PIN_MAX_MS = 3000;

export interface ActiveEntry {
  activeId: string | null;
  /** Highlight `id` now, ignoring the scroll spy until the jump settles. */
  pin: (id: string) => void;
}

interface HashTarget {
  /** Element to scroll to (an entry or a group section). */
  targetId: string;
  /** Entry to highlight. */
  entryId: string;
}

/** Resolve the URL fragment to an entry, or a group mapped to its first entry. */
function hashTarget(ids: readonly string[], groupEntry: Readonly<Record<string, string>>): HashTarget | null {
  if (typeof window === 'undefined') return null;
  let hash: string;
  try {
    hash = decodeURIComponent(window.location.hash.slice(1));
  } catch {
    // Malformed fragment (e.g. `#%`): treat as an unknown anchor.
    return null;
  }
  if (ids.includes(hash)) return { targetId: hash, entryId: hash };
  const entryId = groupEntry[hash];
  return entryId ? { targetId: hash, entryId } : null;
}

function useViewportHeight(): number {
  const [height, setHeight] = useState(() => (typeof window === 'undefined' ? 0 : window.innerHeight));
  useEffect(() => {
    const update = () => setHeight(window.innerHeight);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return height;
}

/**
 * Scroll spy: the first pattern inside the band just below the fixed header.
 * IntersectionObserver only, no scroll listeners. A jump (index click or a deep
 * link on load) pins the highlight, so the last patterns, which can never reach
 * the top of the viewport, still highlight when chosen.
 */
export function useActiveEntry(ids: readonly string[], groupEntry: Readonly<Record<string, string>>): ActiveEntry {
  const [activeId, setActiveId] = useState<string | null>(() => hashTarget(ids, groupEntry)?.entryId ?? null);
  const viewportHeight = useViewportHeight();
  const pinnedUntil = useRef(0);

  const pin = useCallback((id: string) => {
    pinnedUntil.current = Date.now() + PIN_MAX_MS;
    setActiveId(id);
    // Release shortly after the scroll settles so the last IO records (which
    // can name an earlier pattern near the page end) do not win.
    const release = () => {
      pinnedUntil.current = Math.min(pinnedUntil.current, Date.now() + 150);
    };
    window.addEventListener('scrollend', release, { once: true });
    window.setTimeout(() => window.removeEventListener('scrollend', release), PIN_MAX_MS);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);
    if (elements.length === 0) return undefined;

    const visible = new Set<string>();
    const order = new Map(ids.map((id, index) => [id, index]));

    const observer = new IntersectionObserver(
      (records) => {
        for (const record of records) {
          if (record.isIntersecting) visible.add(record.target.id);
          else visible.delete(record.target.id);
        }
        if (visible.size === 0 || Date.now() < pinnedUntil.current) return;
        const first = [...visible].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))[0];
        setActiveId(first);
      },
      // A band from the header's bottom edge to 55% down the viewport. Pixels,
      // not %, so the bottom inset tracks the viewport height; rebuilt on resize.
      { rootMargin: `-${ANCHOR_OFFSET}px 0px -${Math.round(viewportHeight * 0.45)}px 0px`, threshold: 0 },
    );

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [ids, viewportHeight]);

  // Deep link on load: the route is lazy, so the browser's own jump ran before
  // the target existed. Scroll once the sections are in the DOM.
  useEffect(() => {
    const target = hashTarget(ids, groupEntry);
    if (!target) return undefined;
    pin(target.entryId);
    let cancelled = false;
    const jump = () => {
      if (!cancelled) document.getElementById(target.targetId)?.scrollIntoView({ block: 'start' });
    };
    jump();
    // Web fonts swap in after first paint and shift everything above the target.
    void document.fonts?.ready.then(jump);
    return () => {
      cancelled = true;
    };
  }, [ids, groupEntry, pin]);

  return { activeId, pin };
}
