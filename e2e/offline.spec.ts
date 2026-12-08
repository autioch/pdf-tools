import { readFile } from 'node:fs/promises';
import { expect, pdfFile, readPdf, test } from './fixtures';

test('works offline once the page has loaded', async ({ page, context }) => {
  await page.goto('/');
  const offline = page.getByText('Works offline');
  await expect(offline).toBeVisible({ timeout: 15_000 });

  await context.setOffline(true);
  await page.reload();
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 2)]);
  const merge = page.getByRole('button', { name: 'Merge PDFs' });
  await expect(merge).toBeEnabled();
  // Thumbnails come from the pdf.js worker, so they show that it loaded from the cache too.
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb="done"]')).toHaveCount(2);
  const [download] = await Promise.all([page.waitForEvent('download'), merge.click()]);
  expect((await readPdf(await readFile(await download.path()))).widths).toHaveLength(3);
});

test('lists icons that load, for installing and the home screen', async ({ page }) => {
  await page.goto('/');
  const manifest = (await (await page.request.get('/manifest.webmanifest')).json()) as {
    icons: { src: string; type: string }[];
  };
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  for (const { src, type } of [...manifest.icons, { src: touch ?? '', type: 'image/png' }]) {
    const response = await page.request.get(src);
    expect(response.status(), src).toBe(200);
    expect(response.headers()['content-type'], src).toContain(type);
  }
});
