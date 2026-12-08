/// <reference lib="webworker" />
// Built on its own to /sw.js by `scripts/service-worker.mjs`, which fills in the two constants
// below. It must stay a classic script with no imports: module service workers aren't
// supported everywhere yet.

declare const self: ServiceWorkerGlobalScope;
/** The page and every hashed asset of this build. */
declare const PRECACHE: readonly string[];
/** Changes with every build whose files or response headers differ. */
declare const VERSION: string;

const CACHE = `pdf-tools-${VERSION}`;
/** Fetched on first use and kept: pdf.js fonts and decoders, later the OCR engine. */
const RUNTIME_PREFIXES = ['/_astro/', '/pdfjs/', '/ocr/'];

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
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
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

async function cacheFirst(request: Request, keep: boolean): Promise<Response> {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(keep ? fresh(request.url) : request);
  if (keep && response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
  } else {
    const keep = RUNTIME_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
    event.respondWith(cacheFirst(request, keep));
  }
});
