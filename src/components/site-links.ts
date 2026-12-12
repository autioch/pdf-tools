/** A link in the site's header or footer navigation. */
export interface SiteLink {
  readonly href: string;
  readonly label: string;
  /** Shown in the header as well as the footer. */
  readonly header?: boolean;
}

export const REPO_URL = 'https://github.com/autioch/pdf-tools';

/**
 * Every page the navigation points to, in footer order. A content page adds itself here in the
 * change that creates it, so the navigation never links to a page that doesn't exist yet.
 */
export const SITE_LINKS: readonly SiteLink[] = [
  { href: '/privacy/', label: 'Privacy', header: true },
  { href: '/about/', label: 'About', header: true },
  { href: '/faq/', label: 'FAQ' },
  { href: '/tips/', label: 'Tips' },
  { href: '/pdf-facts/', label: 'PDF facts' },
  { href: '/how-it-works/', label: 'How it works' },
  { href: '/not-supported/', label: 'Not supported' },
  { href: '/changelog/', label: 'Changelog' },
  { href: '/terms/', label: 'Terms' },
  { href: '/licenses.txt', label: 'Licenses' },
  { href: REPO_URL, label: 'Source code' },
];

/** True when `href` is the page at `pathname` (a trailing slash doesn't matter). */
export const isCurrent = (href: string, pathname: string): boolean =>
  href.startsWith('/') && href.replace(/\/$/, '') === pathname.replace(/\/$/, '');
