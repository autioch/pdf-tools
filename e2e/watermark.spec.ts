import { readFile } from 'node:fs/promises';
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { expect, expectAccessible, pdfFile, test, openMoreSettings } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await openMoreSettings(page);
});

/** Width and height of each image drawn on each page of a saved PDF. */
async function pageImages(bytes: Buffer) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const xObjects = page.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    return (xObjects?.values() ?? []).flatMap((ref) => {
      const image = doc.context.lookup(ref);
      if (!(image instanceof PDFRawStream)) return [];
      return [String(image.dict.get(PDFName.of('Width')))];
    });
  });
}

async function save(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  return readFile(await download.path());
}

test('lays the watermark text over every page', async ({ page }) => {
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
  await expect(page.getByText('2 files · 3 pages')).toBeVisible();
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(2);
  await page.getByLabel('Add a watermark').check();
  const text = page.getByLabel('Watermark text');
  await expect(text).toBeFocused();
  await expect(text).toHaveAccessibleDescription('Type the text to put on every page.');
  await text.fill('Draft – nur zur Ansicht');
  await expect(text).toHaveAccessibleDescription(/doesn’t protect them/);
  await page.getByLabel('Where to put the watermark').selectOption('bottom');
  await page.getByLabel('How strong the watermark is').selectOption('strong');
  await expectAccessible(page, 'watermark options');

  const images = await pageImages(await save(page));
  expect(images).toHaveLength(3);
  // The same drawn text on every page.
  const [first] = images[0] ?? [];
  expect(first).toBeDefined();
  expect(images.map((list) => list.length)).toEqual([1, 1, 1]);
  expect(new Set(images.flat())).toEqual(new Set([first]));
});

test('saves without a watermark while its text is empty', async ({ page }) => {
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 1)]);
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(2);
  await page.getByLabel('Add a watermark').check();
  expect(await pageImages(await save(page))).toEqual([[], []]);
});
