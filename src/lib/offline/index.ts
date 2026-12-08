/** Offline support: a service worker that caches the page and its files. */

/**
 * Register `/sw.js` once the page is idle, and call `onReady` when a service worker is active,
 * which means the page and its files are cached and it will load offline. Does nothing in
 * browsers without service workers.
 */
export { registerOffline } from './register';
