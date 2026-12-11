/// <reference lib="webworker" />
// Built on its own to /sw.js by `scripts/service-worker.mjs`, which fills in the constants
// below. It must stay a classic script with no imports: module service workers aren't
// supported everywhere yet.

declare const self: ServiceWorkerGlobalScope;
/** The page and every hashed asset of this build. */
declare const PRECACHE: readonly string[];
/** Changes with every build whose files or response headers differ. */
declare const VERSION: string;
/** Changes only when the files under /pdfjs/ or /ocr/, or the response headers, change. */
declare const ASSETS_VERSION: string;

const CACHE = `pdf-tools-${VERSION}`;
/**
 * pdf.js fonts and decoders, and the OCR engine and languages: fetched on first use and kept
 * apart, so an update of the page doesn't throw away languages kept for offline use.
 */
const ASSETS = `pdf-tools-assets-${ASSETS_VERSION}`;
const ASSET_PREFIXES = ['/pdfjs/', '/ocr/'];

// Makes this file a module for the type checker; the build drops it.
export {};

// Hashed assets are `immutable` in the HTTP cache, so a plain fetch could hand back a copy
// stored before the headers changed (e.g. without the COEP header a worker needs). Responses
// kept here must come from the server.
const fresh = (url: string) => new Request(url, { cache: 'reload' });

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map(fresh)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE && key !== ASSETS).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** The newest page when online; the cached one when not. */
async function networkFirst(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = (await cache.match(request, { ignoreSearch: true })) ?? (await cache.match('/'));
    if (cached) return cached;
    throw error;
  }
}

/** A cached response; otherwise fetched, and kept when `keep` names a cache. */
async function cacheFirst(request: Request, keep: string | null): Promise<Response> {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(keep ? fresh(request.url) : request);
  if (keep && response.ok) await (await caches.open(keep)).put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
  } else {
    const asset = ASSET_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
    // Lazy chunks are precached; one requested before that finishes is kept all the same.
    const keep = asset ? ASSETS : url.pathname.startsWith('/_astro/') ? CACHE : null;
    event.respondWith(cacheFirst(request, keep));
  }
});
