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
