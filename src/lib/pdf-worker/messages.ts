/** Shown when the browser runs out of memory or kills the worker (the usual cause of a crash). */
export const OUT_OF_MEMORY =
  'Your browser stopped the job, probably because it ran out of memory. Try fewer or smaller files.';

/**
 * Shown when the worker's script never started: blocked or failed to download (e.g. a stale
 * offline copy without the headers the page now needs).
 */
export const LOAD_FAILED = 'Couldn’t load part of this page. Reload it and try again.';
