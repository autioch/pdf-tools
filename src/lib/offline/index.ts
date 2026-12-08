/** Offline support: a service worker that caches the page and its files. */

/**
 * Register `/sw.js` once the page is idle, and call `onReady` when a service worker is active,
 * which means the page and its files are cached and it will load offline. Does nothing in
 * browsers without service workers.
 */
export { registerOffline } from './register';

/**
 * Follow whether the page can be installed as an app: a button when the browser offers it
 * (`beforeinstallprompt`), a hint on iPhone and iPad Safari, nothing when it already runs
 * installed. `onChange` is called at once and after every change.
 */
export { watchInstall, type InstallOffer, type InstallWatch } from './install';
