/** The browser features the tools can't work without. */
export type Feature = 'Worker' | 'module workers' | 'OffscreenCanvas' | 'createImageBitmap';

/**
 * Whether `new Worker(url, { type: 'module' })` is understood. Browsers that don't know the
 * option never read it; the bad URL then throws before anything is fetched, so nothing starts
 * and the CSP sees no request.
 */
function supportsModuleWorkers(WorkerClass: typeof Worker): boolean {
  let read = false;
  const options = {
    get type(): WorkerType {
      read = true;
      return 'module';
    },
  };
  try {
    new WorkerClass('http://[', options).terminate();
  } catch {
    // Expected: the URL is invalid on purpose.
  }
  return read;
}

/** The globals checked; old browsers lack some of them. */
export interface BrowserScope {
  readonly Worker?: typeof Worker | undefined;
  readonly OffscreenCanvas?: typeof OffscreenCanvas | undefined;
  readonly createImageBitmap?: typeof createImageBitmap | undefined;
}

/** Features from {@link Feature} that `scope` (the page's global object) lacks. */
export function missingFeatures(scope: BrowserScope = globalThis): Feature[] {
  const missing: Feature[] = [];
  if (typeof scope.Worker !== 'function') missing.push('Worker', 'module workers');
  else if (!supportsModuleWorkers(scope.Worker)) missing.push('module workers');
  if (typeof scope.OffscreenCanvas !== 'function') missing.push('OffscreenCanvas');
  if (typeof scope.createImageBitmap !== 'function') missing.push('createImageBitmap');
  return missing;
}
