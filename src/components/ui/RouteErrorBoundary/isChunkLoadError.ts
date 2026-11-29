/**
 * True when a lazy route chunk failed to download. After a deploy the hashed
 * chunk names change, so a tab opened before the deploy asks for files that no
 * longer exist. A reload fixes it; a generic "something broke" message does not.
 */
export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === 'ChunkLoadError') return true;
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(
    error.message
  );
}
