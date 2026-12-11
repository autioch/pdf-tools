import { readFile } from 'node:fs/promises';
import { PDFDocument, degrees } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const rows = (page: Page) =>
  page.getByRole('list', { name: 'Files to merge, in order' }).getByRole('listitem');

/** A PNG of a "scanned" page (A4 at 150 dpi) with a few words on it, drawn by the browser. */
async function scanImage(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(1240, 1754);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no canvas');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#111';
    context.font = 'bold 64px sans-serif';
    context.fillText('INVOICE NUMBER 4821', 120, 300);
    context.font = '48px serif';
    context.fillText('Total due: 1250 dollars', 120, 420);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let text = '';
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  });
  return Buffer.from(base64, 'base64');
}

/** A PDF whose only content is that image, like a scanner makes. */
async function scannedPdf(png: Buffer, rotation = 0): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const image = await doc.embedPng(png);
  const page = doc.addPage([595.28, 841.89]);
  page.drawImage(image, { x: 0, y: 0, width: 595.28, height: 841.89 });
  page.setRotation(degrees(rotation));
  return Buffer.from(await doc.save());
}

test('makes a scan searchable', async ({ page }) => {
  test.slow(); // The OCR engine and language data are a few MB, and reading a page takes seconds.
  await page.goto('/');
  const pdf = await scannedPdf(await scanImage(page));
  const input = page.locator('[data-ref="input"]');
  await input.setInputFiles([{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf }]);

  const card = rows(page).first();
  await expect(card.getByText('Looks like a scan')).toBeVisible();
  await card.getByRole('checkbox', { name: 'Make the text searchable: scan.pdf' }).check();
  await expect(card.getByRole('combobox', { name: 'Language of the text: scan.pdf' })).toHaveValue(
    'eng',
  );

  // Slow the language data down, so the step before reading stays on screen long enough to see.
  await page.context().route('**/ocr/eng.traineddata.gz', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120_000 }),
    (async () => {
      await page.getByRole('button', { name: 'Save PDF' }).click();
      await expect(page.getByRole('status')).toHaveText(
        'Getting the text reader ready (up to 4 MB the first time)…',
      );
      await expect(page.getByRole('progressbar', { name: 'Progress' })).not.toHaveAttribute(
        'value',
      );
    })(),
  ]);
  const searchable = await readFile(await download.path());

  // Our own text extraction (the card's excerpt) now reads the words.
  await page.getByRole('button', { name: 'Clear all' }).click();
  await input.setInputFiles([
    { name: 'searchable.pdf', mimeType: 'application/pdf', buffer: searchable },
  ]);
  const result = rows(page).first();
  await expect(result.getByText(/INVOICE NUMBER 4821/)).toBeVisible();
  await expect(result.getByText('Looks like a scan')).toHaveCount(0);
});

test('stops reading text when canceled, and reads again after', async ({ page }) => {
  test.slow();
  await page.goto('/');
  const pdf = await scannedPdf(await scanImage(page), 90);
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf }]);
  const card = rows(page).first();
  await card.getByRole('checkbox', { name: 'Make the text searchable: scan.pdf' }).check();
  const save = page.getByRole('button', { name: 'Save PDF' });

  await save.click();
  await expect(page.getByText(/Reading the text of “scan\.pdf”, page 1 of 1/)).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Stopped. Nothing was saved.')).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 120_000 }),
    save.click(),
  ]);
  expect((await readFile(await download.path())).length).toBeGreaterThan(0);
});

test.describe('in a Polish browser', () => {
  test.use({ locale: 'pl-PL' });

  test('reads Polish text by default', async ({ page }) => {
    await page.goto('/');
    const pdf = await scannedPdf(await scanImage(page));
    await page
      .locator('[data-ref="input"]')
      .setInputFiles([{ name: 'skan.pdf', mimeType: 'application/pdf', buffer: pdf }]);
    const card = rows(page).first();
    await card.getByRole('checkbox', { name: 'Make the text searchable: skan.pdf' }).check();
    await expect(
      card.getByRole('combobox', { name: 'Language of the text: skan.pdf' }),
    ).toHaveValue('pol');
  });
});

test('saves the text it reads from a scan as a text file', async ({ page }) => {
  test.slow(); // The OCR engine and language data are a few MB, and reading a page takes seconds.
  await page.goto('/');
  const pdf = await scannedPdf(await scanImage(page));
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf }]);
  await expect(page.getByText('1 file · 1 page')).toBeVisible();
  await page.getByLabel('Text (.txt)').check();
  await rows(page)
    .first()
    .getByRole('checkbox', { name: 'Make the text searchable: scan.pdf' })
    .check();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    page.getByRole('button', { name: 'Save text' }).click(),
  ]);
  const text = await readFile(await download.path(), 'utf8');
  expect(text).toMatch(/INVOICE NUMBER 4821\n+Total due: 1250 dollars\n$/);
});

test('says a language not on this device needs the internet once', async ({ page, context }) => {
  // Not every browser reports offline emulation to the page, so say it the way a device does.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false });
  });
  await page.goto('/');
  await expect(page.getByText('Works offline:')).toBeVisible({ timeout: 15_000 });
  const pdf = await scannedPdf(await scanImage(page));
  await context.setOffline(true);
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf }]);
  const card = rows(page).first();
  await expect(card.getByText('Looks like a scan')).toBeVisible();
  await card.getByRole('checkbox', { name: 'Make the text searchable: scan.pdf' }).check();
  await card.getByRole('combobox', { name: 'Language of the text: scan.pdf' }).selectOption('spa');
  await page.getByRole('button', { name: 'Save PDF' }).click();
  await expect(page.getByRole('status').first()).toHaveText(
    'Reading Spanish text needs the internet the first time, to download it. Connect and try again; after that it works offline.',
  );
});
