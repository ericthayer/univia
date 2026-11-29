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

function hashId(ids: readonly string[]): string | null {
  if (typeof window === 'undefined') return null;
  const hash = decodeURIComponent(window.location.hash.slice(1));
  return ids.includes(hash) ? hash : null;
}

/**
 * Scroll spy: the first pattern inside the band just below the fixed header.
 * IntersectionObserver only, no scroll listeners. A jump (index click or a deep
 * link on load) pins the highlight, so the last patterns, which can never reach
 * the top of the viewport, still highlight when chosen.
 */
export function useActiveEntry(ids: readonly string[]): ActiveEntry {
  const [activeId, setActiveId] = useState<string | null>(() => hashId(ids));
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
      // A band from the header's bottom edge to 55% down the viewport.
      { rootMargin: `-${ANCHOR_OFFSET}px 0px -45% 0px`, threshold: 0 },
    );

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [ids]);

  // Deep link on load: the route is lazy, so the browser's own jump ran before
  // the target existed. Scroll once the sections are in the DOM.
  useEffect(() => {
    const id = hashId(ids);
    if (!id) return undefined;
    pin(id);
    let cancelled = false;
    const jump = () => {
      if (!cancelled) document.getElementById(id)?.scrollIntoView({ block: 'start' });
    };
    jump();
    // Web fonts swap in after first paint and shift everything above the target.
    void document.fonts?.ready.then(jump);
    return () => {
      cancelled = true;
    };
  }, [ids, pin]);

  return { activeId, pin };
}
