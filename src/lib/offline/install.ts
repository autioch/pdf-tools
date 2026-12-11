/** What the page can offer for installing it as an app. */
export type InstallOffer =
  /** The browser offered installation: show a button that calls {@link InstallWatch.install}. */
  | 'button'
  /** iPhone or iPad Safari: no install event, but "Add to Home Screen" works; show how. */
  | 'ios-hint'
  /** Already installed, or a browser with no way to install: show nothing. */
  | 'none';

export interface InstallWatch {
  /** Open the browser's install dialog. Does nothing unless the offer is `'button'`. */
  install(): Promise<void>;
}

/** Chromium's `beforeinstallprompt` event; not in TypeScript's DOM types. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed' }>;
}

const isPromptEvent = (event: Event): event is InstallPromptEvent =>
  'prompt' in event && typeof event.prompt === 'function';

export function runsInstalled(): boolean {
  // Safari on iOS reports the home-screen app through its own flag.
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone || matchMedia('(display-mode: standalone)').matches;
}

/** Safari on iPhone or iPad. iPadOS asks for desktop sites, so it says "Macintosh" with touch. */
function isIosSafari(): boolean {
  const agent = navigator.userAgent;
  const apple =
    /iPhone|iPad|iPod/.test(agent) || (agent.includes('Macintosh') && navigator.maxTouchPoints > 1);
  // Other browsers on iOS use Safari's engine but name themselves.
  return apple && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(agent);
}

/** Follow what installing the page looks like right now, and report every change. */
export function watchInstall(onChange: (offer: InstallOffer) => void): InstallWatch {
  let pending: InstallPromptEvent | null = null;
  const report = (offer: InstallOffer) => {
    if (offer !== 'button') pending = null;
    onChange(offer);
  };

  if (runsInstalled()) {
    report('none');
    return { install: () => Promise.resolve() };
  }
  report(isIosSafari() ? 'ios-hint' : 'none');

  window.addEventListener('beforeinstallprompt', (event) => {
    if (!isPromptEvent(event)) return;
    // Keep the browser's own mini prompt away; the page offers its button instead.
    event.preventDefault();
    pending = event;
    report('button');
  });
  window.addEventListener('appinstalled', () => report('none'));

  return {
    async install() {
      const event = pending;
      if (!event) return;
      // An event can prompt only once; the browser sends a new one if it may ask again.
      report('none');
      await event.prompt();
      await event.userChoice;
    },
  };
}
