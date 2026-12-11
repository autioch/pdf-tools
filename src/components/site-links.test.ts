import { describe, expect, it } from 'vitest';
import { isCurrent, SITE_LINKS } from './site-links';

describe('site links', () => {
  it('marks only the page being shown, with or without a trailing slash', () => {
    expect(isCurrent('/privacy', '/privacy/')).toBe(true);
    expect(isCurrent('/privacy', '/about')).toBe(false);
    expect(isCurrent('https://github.com/x', '/')).toBe(false);
  });

  it('lists each page once', () => {
    const hrefs = SITE_LINKS.map((link) => link.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
