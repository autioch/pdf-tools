import { readFile } from 'node:fs/promises';
import { PDFDict, PDFDocument, PDFName } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { makePng } from '../src/lib/pdf/test-utils';
import { expect, expectAccessible, openDetails, pdfFile, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

const input = (page: Page) => page.locator('[data-ref="input"]');
const signature = {
  name: 'signature.png',
  mimeType: 'image/png',
  buffer: Buffer.from(makePng(60, 20, 0x20)),
};

/** How many images each page of a saved PDF draws. */
async function imagesPerPage(bytes: Buffer): Promise<number[]> {
  const doc = await PDFDocument.load(bytes);
  return doc
    .getPages()
    .map(
      (page) =>
        page.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys().length ?? 0,
    );
}

async function save(page: Page, button: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button }).click(),
  ]);
  return readFile(await download.path());
}

test('puts a signature on the last kept page, with a preview', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 3)]);
  await openDetails(page, 'a.pdf');
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(1);
  await page.getByLabel('Pages to use: a.pdf').selectOption('except');
  await page.getByLabel('Page numbers: a.pdf').fill('3');
  await page.getByLabel('Add a signature or stamp: a.pdf').setInputFiles(signature);

  await expect(page.getByText('signature.png')).toBeVisible();
  await expect(page.getByLabel('Remove the signature or stamp: a.pdf')).toBeFocused();
  await expect(page.locator('canvas[data-slot="stamp-preview"]')).toBeVisible();
  await expect(page.getByLabel('Pages to put it on: a.pdf')).toHaveValue('last');
  await expect(page.getByText('It isn’t a digital signature.')).toBeVisible();
  await page.getByLabel('Where on the page: a.pdf').selectOption('top-right');
  await page.getByLabel('Remove white background: a.pdf').check();
  await page.getByLabel('Size of the signature or stamp: a.pdf').fill('40');
  await expectAccessible(page, 'signature added');

  expect(await imagesPerPage(await save(page, 'Save PDF'))).toEqual([0, 1]);
});

test('asks for a kept page number and goes on every page when asked', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
  await openDetails(page, 'a.pdf');
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(2);
  await page.getByLabel('Add a signature or stamp: a.pdf').setInputFiles(signature);
  const pages = page.getByLabel('Pages to put it on: a.pdf');
  await pages.selectOption('number');
  const number = page.getByLabel('Page number for the signature or stamp: a.pdf');
  await number.fill('5');
  await expect(page.getByText('Page 5 isn’t among the pages you’re keeping.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Merge PDFs' })).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText(
    'Check which page gets the signature or stamp in “a.pdf”.',
  );
  await number.fill('1');
  expect(await imagesPerPage(await save(page, 'Merge PDFs'))).toEqual([1, 0, 0]);

  await pages.selectOption('all');
  expect(await imagesPerPage(await save(page, 'Merge PDFs'))).toEqual([1, 1, 0]);

  await page.getByLabel('Remove the signature or stamp: a.pdf').click();
  await expect(page.getByLabel('Add a signature or stamp: a.pdf')).toBeFocused();
  expect(await imagesPerPage(await save(page, 'Merge PDFs'))).toEqual([0, 0, 0]);
});

test('turns down a file that isn’t a PNG or JPEG', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 1)]);
  await openDetails(page, 'a.pdf');
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(1);
  await page.getByLabel('Add a signature or stamp: a.pdf').setInputFiles({
    name: 'notes.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not an image'),
  });
  await expect(
    page.getByText('Couldn’t use “notes.png”. Choose a PNG or JPEG image.'),
  ).toBeVisible();
  await expect(page.getByLabel('Pages to put it on: a.pdf')).toBeHidden();
});
