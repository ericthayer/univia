import { useEffect, useState } from 'react';

const POLL_INTERVAL_MS = 500;
const MAX_POLLS = 20;

function hasModelContext(): boolean {
  return typeof document !== 'undefined' && typeof document.modelContext?.registerTool === 'function';
}

/**
 * True once the browser exposes `document.modelContext`. Polls briefly
 * because an extension or polyfill may inject it after the app mounts.
 * One shared check replaces a poll per tool hook.
 */
export function useModelContextSupported(): boolean {
  const [supported, setSupported] = useState(hasModelContext);

  useEffect(() => {
    if (supported) return undefined;
    let polls = 0;
    const timer = window.setInterval(() => {
      polls += 1;
      if (hasModelContext()) {
        setSupported(true);
        window.clearInterval(timer);
      } else if (polls >= MAX_POLLS) {
        window.clearInterval(timer);
      }
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [supported]);

  return supported;
}
