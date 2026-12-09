import { expect, test } from './fixtures';

test('llms.txt describes the site for AI agents, and robots.txt lets them in', async ({ page }) => {
  const response = await page.request.get('/llms.txt');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toBe('text/plain; charset=utf-8');
  const text = await response.text();
  expect(text.startsWith('# PDF Tools')).toBe(true);
  expect(text).toContain('No API');
  expect(text).toContain('never uploaded');

  // Its links point at real places: the site's own files exist, the rest are the repository.
  for (const [, url] of text.matchAll(/\]\((https:\/\/[^)]+)\)/g)) {
    const link = new URL(url ?? '');
    if (link.hostname === 'pdf.jakub.page') {
      expect((await page.request.get(link.pathname)).ok(), url).toBe(true);
    } else {
      expect(link.href, url).toMatch(/^https:\/\/github\.com\/autioch\/pdf-tools(\/issues)?$/);
    }
  }

  const robots = await (await page.request.get('/robots.txt')).text();
  expect(robots).toMatch(/User-agent: \*\s+Allow: \//);
  expect(robots).not.toContain('Disallow');
});
