/** Waits for an idle moment so registering never competes with the first render. */
function whenIdle(run: () => void): void {
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 5000 });
  else setTimeout(run, 2000);
}

export function registerOffline(onReady: () => void): void {
  if (!('serviceWorker' in navigator)) return;
  whenIdle(() => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(onReady)
      // Without a service worker the page still works; only offline use is lost.
      .catch(() => undefined);
  });
}
