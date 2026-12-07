import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, pdfFile, readPdf, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

const input = (page: Page) => page.locator('[data-ref="input"]');
const rows = (page: Page) =>
  page.getByRole('list', { name: /files to merge/i }).getByRole('listitem');

test('merges files in the chosen order and downloads the result', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 3)]);
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByText('2 files · 5 pages')).toBeVisible();

  await page.getByRole('button', { name: 'Move up: b.pdf' }).click();
  await expect(rows(page).first()).toContainText('b.pdf');

  await page.getByLabel('Output file name').fill('combined');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);

  expect(download.suggestedFilename()).toBe('combined.pdf');
  const result = await readPdf(await readFile(await download.path()));
  expect(result.widths).toEqual([100, 101, 102, 100, 101]); // b (3 pages) then a (2 pages)
  expect(result.title).toBe('combined');
  await expect(page.getByRole('status')).toContainText('Done! combined.pdf is in your downloads.');
});

test('flags non-PDF files and skips them', async ({ page }) => {
  await input(page).setInputFiles([
    await pdfFile('a.pdf', 1),
    { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not really a pdf') },
  ]);
  await expect(rows(page).nth(1)).toContainText('This doesn’t look like a PDF.');
  await expect(page.getByRole('button', { name: 'Merge PDFs' })).toBeDisabled();
  await expect(page.getByRole('status')).toContainText(
    'Add one more PDF and you’re ready to merge.',
  );
});

test('keeps keyboard focus on the moved row', async ({ page }) => {
  await input(page).setInputFiles([
    await pdfFile('a.pdf', 1),
    await pdfFile('b.pdf', 1),
    await pdfFile('c.pdf', 1),
  ]);
  await expect(rows(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Move down: a.pdf' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Move down: a.pdf' })).toBeFocused();
  await page.keyboard.press('Enter');
  // a.pdf is now last: "down" is disabled, focus falls back to another action on the same row.
  await expect(rows(page).last()).toContainText('a.pdf');
  await expect(page.getByRole('button', { name: 'Move up: a.pdf' })).toBeFocused();
});

test('removes files and clears the list', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 1)]);
  await page.getByRole('button', { name: 'Remove: a.pdf' }).click();
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(rows(page)).toHaveCount(0);
});
