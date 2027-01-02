import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { makeLimitedPdf } from '../src/lib/pdf/test-utils';
import { expect, openMoreSettings, pageTexts, pdfFile, readPdf, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await openMoreSettings(page);
});

const input = (page: Page) => page.locator('[data-ref="input"]');

test('sums up the settings while closed, and opens for a margin to check', async ({ page }) => {
  const more = page.getByText('More settings', { exact: true });
  const summary = page.locator('[data-ref="more-summary"]');
  await page.getByLabel('Page size', { exact: true }).selectOption('A4');
  await page.getByLabel('Add page numbers').check();
  await page.getByLabel('Title', { exact: true }).fill('Minutes');
  await page.getByLabel('Margins').selectOption('add');
  await more.click();
  await expect(page.getByLabel('Page size', { exact: true })).toBeHidden();
  await expect(summary).toHaveText(
    'A4 pages · 10 mm white margin · page numbers · title “Minutes”',
  );

  await more.click();
  await page.getByLabel('Margin on every side, in mm').fill('500');
  await more.click();
  await input(page).setInputFiles([await pdfFile('a.pdf', 1)]);
  // Saving waits for a width that works, so the field comes back into view.
  await expect(page.getByLabel('Margin on every side, in mm')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Check the margin width.');
  await expect(page.getByRole('button', { name: 'Save PDF' })).toBeDisabled();
});

test('removes the restrictions only when asked', async ({ page }) => {
  const remove = page.getByRole('checkbox', { name: /Remove the restrictions/ });
  await input(page).setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 1)]);
  await expect(page.getByText('2 files · 2 pages')).toBeVisible();
  await expect(remove).toBeHidden();

  await input(page).setInputFiles([
    {
      name: 'statement.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await makeLimitedPdf(1)),
    },
  ]);
  await expect(remove).toBeVisible();
  await remove.check();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  await expect(page.getByRole('status')).not.toContainText('keeps the limits');
  const bytes = await readFile(await download.path());
  expect(await readPdf(bytes)).toMatchObject({ widths: [100, 100, 150], encrypted: false });
});

test('stores the title and author typed for the merged file', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 1)]);
  const title = page.getByLabel('Title', { exact: true });
  await expect(title).toHaveAttribute('placeholder', 'merged');
  await page.getByLabel('File name').fill('report.pdf');
  await expect(title).toHaveAttribute('placeholder', 'report');
  await title.fill('Annual report 2026');
  await page.getByLabel('Author', { exact: true }).fill('Zoë Smith');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const saved = await readPdf(await readFile(await download.path()));
  expect(saved).toMatchObject({ title: 'Annual report 2026', author: 'Zoë Smith' });
});

test('numbers the pages of the result where asked', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
  await expect(page.getByText('2 files · 3 pages')).toBeVisible();
  const where = page.getByLabel('Where to put the page numbers');
  await expect(where).toBeHidden();
  await page.getByLabel('Add page numbers').check();
  await where.selectOption('Top right');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const pages = await pageTexts(await readFile(await download.path()));
  expect(pages.map((items) => items.map((item) => item.text))).toEqual([['1'], ['2'], ['3']]);
  for (const [number] of pages) {
    expect(number?.right).toBeCloseTo(24, 0);
    expect(number?.top).toBeLessThan(40);
  }
});

test('fits every page to the chosen paper size', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
  await expect(page.getByText('2 files · 3 pages')).toBeVisible();
  await page.getByLabel('Page size', { exact: true }).selectOption('A4');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const doc = await PDFDocument.load(await readFile(await download.path()));
  expect(doc.getPages().map((p) => [p.getWidth(), p.getHeight()])).toEqual(
    Array.from({ length: 3 }, () => [595.28, 841.89]),
  );
});

test('says which page sizes the result keeps until a paper size is chosen', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 1)]);
  const select = page.getByLabel('Page size', { exact: true });
  await expect(select).toHaveAccessibleDescription(
    'Pages keep their size, 35 × 71 mm. Choose A4 or Letter to change it.',
  );
  await select.selectOption('A4');
  await expect(page.getByText('Pages keep their size')).toBeHidden();
});
