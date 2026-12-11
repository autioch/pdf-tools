import { expect, test } from './fixtures';

test('the home page carries a canonical link, a preview image and app data', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://pdf.jakub.page/',
  );

  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toBe('https://pdf.jakub.page/og-image.png');
  const png = await page.request.get(new URL(image ?? '').pathname);
  expect(png.headers()['content-type']).toBe('image/png');

  const json = await page.locator('script[type="application/ld+json"]').textContent();
  const data = JSON.parse(json ?? '');
  expect(data['@type']).toBe('WebApplication');
  expect(data.url).toBe('https://pdf.jakub.page/');
});

test('the sitemap lists the listed pages only, and robots.txt points at it', async ({ page }) => {
  const robots = await (await page.request.get('/robots.txt')).text();
  expect(robots).toContain('Sitemap: https://pdf.jakub.page/sitemap-index.xml');

  const index = await (await page.request.get('/sitemap-index.xml')).text();
  const sitemaps = [...index.matchAll(/<loc>https:\/\/pdf\.jakub\.page(\/[^<]+)<\/loc>/g)];
  expect(sitemaps.length).toBeGreaterThan(0);
  const pages: string[] = [];
  for (const [, path] of sitemaps) {
    const xml = await (await page.request.get(path ?? '')).text();
    pages.push(...[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc ?? ''));
  }
  expect(pages).toContain('https://pdf.jakub.page/');
  expect(pages.filter((url) => /404|research/.test(url))).toEqual([]);

  // Every page in it is a real page that may be indexed.
  for (const url of pages) {
    await page.goto(new URL(url).pathname);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  }
});
