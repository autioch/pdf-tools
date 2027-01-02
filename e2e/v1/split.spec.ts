import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, pdfFile, readPdf, test, unzip } from '../fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

const input = (page: Page) => page.locator('[data-ref="input"]');

async function saveZip(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save ZIP' }).click(),
  ]);
  return {
    name: download.suggestedFilename(),
    entries: unzip(await readFile(await download.path())),
  };
}

test('splits files into separate PDFs in a ZIP', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 5), await pdfFile('b.pdf', 2)]);
  await expect(page.getByText('2 files · 7 pages')).toBeVisible();
  await page.getByLabel('Separate PDFs in a ZIP').check();
  await expect(page.getByText('2 files · 7 pages · 7 new PDFs')).toBeVisible();

  await page.getByLabel('How to split a.pdf').selectOption('every');
  await page.getByLabel('Pages in each PDF: a.pdf').fill('2');
  await expect(page.getByText('3 PDFs: 1–2 · 3–4 · 5')).toBeVisible();
  await page.getByLabel('Output file name').fill('parts');
  await expect(page.getByLabel('Title', { exact: true })).toHaveAttribute('placeholder', '');
  await page.getByLabel('Title', { exact: true }).fill('Minutes');

  const { name, entries } = await saveZip(page);
  expect(name).toBe('parts.zip');
  expect([...entries.keys()]).toEqual([
    'a-p1-2.pdf',
    'a-p3-4.pdf',
    'a-p5.pdf',
    'b-p1.pdf',
    'b-p2.pdf',
  ]);
  const widths = await Promise.all(
    [...entries.values()].map(async (pdf) => (await readPdf(pdf)).widths),
  );
  expect(widths).toEqual([[100, 101], [102, 103], [104], [100], [101]]);
  const titles = await Promise.all(
    [...entries.values()].map(async (pdf) => (await readPdf(pdf)).title),
  );
  expect(titles).toEqual([1, 2, 3, 4, 5].map((n) => `Minutes (part ${n})`));
  await expect(page.getByRole('status')).toContainText('Done! parts.zip is in your downloads.');
});

test('splits by typed ranges, within the chosen pages', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('report.pdf', 6)]);
  // The card grows as its details and thumbnail arrive, moving the controls below it.
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(1);
  await page.getByLabel('Separate PDFs in a ZIP').check();
  await page.getByLabel('Pages to use: report.pdf').selectOption('except');
  await page.getByLabel('Page numbers: report.pdf').fill('2');
  await page.getByLabel('How to split report.pdf').selectOption('ranges');
  const ranges = page.getByLabel('Pages for each PDF: report.pdf');

  await ranges.fill('1-3; 2');
  await expect(page.getByText('“2” has none of the pages you’re keeping.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save ZIP' })).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText('Check how to split “report.pdf”.');

  await ranges.fill('1-3; 6-4');
  const { name, entries } = await saveZip(page);
  expect(name).toBe('report-split.zip');
  expect([...entries.keys()]).toEqual(['report-p1_3.pdf', 'report-p6_5_4.pdf']);
  const widths = await Promise.all(
    [...entries.values()].map(async (pdf) => (await readPdf(pdf)).widths),
  );
  expect(widths).toEqual([
    [100, 102],
    [105, 104, 103],
  ]);
});

test('goes back to one merged PDF', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
  // The options below the list move while the cards are checked and their thumbnails drawn,
  // so a click aimed earlier can land beside the radio (seen in Firefox).
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(2);
  await page.getByLabel('Separate PDFs in a ZIP').check();
  await expect(page.getByLabel('How to split a.pdf')).toBeVisible();
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(2);
  await page.getByLabel('One PDF').check();
  await expect(page.getByLabel('How to split a.pdf')).toBeHidden();
  await expect(page.getByLabel('Output file name')).toHaveAttribute('placeholder', 'merged.pdf');
  await expect(page.getByRole('button', { name: 'Merge PDFs' })).toBeEnabled();
});
