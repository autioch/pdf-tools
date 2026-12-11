import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';
import { expect, readPdf, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

/** A photo-like JPEG (noise, at high quality) drawn by the browser. */
async function photo(page: Page, size: number): Promise<Uint8Array> {
  const bytes = await page.evaluate(async (side) => {
    const canvas = new OffscreenCanvas(side, side);
    const context = canvas.getContext('2d');
    if (!context) return '';
    const pixels = context.createImageData(side, side);
    crypto.getRandomValues(pixels.data.subarray(0, 65_536));
    for (let i = 0; i < pixels.data.length; i++) {
      pixels.data[i] = (i % 4 === 3 ? 255 : (pixels.data[i % 65_536] ?? 0) ^ (i >> 10)) & 0xff;
    }
    context.putImageData(pixels, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
    // Base64 crosses into Node far faster than an array of numbers.
    const data = new Uint8Array(await blob.arrayBuffer());
    let text = '';
    for (let at = 0; at < data.length; at += 32_768) {
      text += String.fromCharCode(...data.subarray(at, at + 32_768));
    }
    return btoa(text);
  }, size);
  return new Uint8Array(Buffer.from(bytes, 'base64'));
}

async function scanPdf(jpeg: Uint8Array): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const image = await doc.embedJpg(jpeg);
  doc.addPage([595, 842]).drawImage(image, { x: 0, y: 0, width: 595, height: 842 });
  return Buffer.from(await doc.save());
}

test('makes a scanned PDF smaller when asked, keeping its pages', async ({ page }) => {
  const original = await scanPdf(await photo(page, 1500));
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: original }]);
  // The file's card appears once it's read and pushes the options down: click after that.
  await expect(page.getByText('1 file · 1 page')).toBeVisible();
  await page.getByLabel('Make it smaller').check();
  await expect(page.getByLabel('How small')).toHaveValue('screen');
  await page.getByLabel('How small').selectOption('smallest');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save PDF' }).click(),
  ]);
  const bytes = await readFile(await download.path());
  expect(bytes.length).toBeLessThan(original.length / 2);
  expect((await readPdf(bytes)).widths).toEqual([595]);
  await expect(page.getByRole('status')).toContainText(/\(\d.* down from \d/);
});

test('keeps one copy of a file merged twice, even without the option', async ({ page }) => {
  const original = await scanPdf(await photo(page, 600));
  const file = { mimeType: 'application/pdf', buffer: original };
  await page.locator('[data-ref="input"]').setInputFiles([
    { name: 'a.pdf', ...file },
    { name: 'b.pdf', ...file },
  ]);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const bytes = await readFile(await download.path());
  expect((await readPdf(bytes)).widths).toEqual([595, 595]);
  expect(bytes.length).toBeLessThan(original.length * 1.2);
  await expect(page.getByRole('status')).not.toContainText('down from');
});

test('estimates the size and says how much there is to shrink', async ({ page }) => {
  const scan = await scanPdf(await photo(page, 800));
  const text = await PDFDocument.create();
  text.addPage([595, 842]);
  await page.locator('[data-ref="input"]').setInputFiles([
    { name: 'scan.pdf', mimeType: 'application/pdf', buffer: scan },
    { name: 'text.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await text.save()) },
  ]);
  await expect(page.getByText(/^2 files · 2 pages · about [\d.]+ (KB|MB)$/)).toBeVisible();
  await expect(
    page.getByText(/Images are [\d.]+ (KB|MB) of the [\d.]+ (KB|MB), so this can help a lot\./),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Remove: scan.pdf' }).click();
  await expect(page.locator('[data-ref="shrink-hint"]')).toHaveText(
    'Mostly text and fonts, so this won’t change much. Shrinks large photos and scans. Text and drawings stay sharp.',
  );
});

/** A page with a chart-like image: 1200 px square, 64 flat colors scattered so it's large. */
async function chartPdf(): Promise<Buffer> {
  const pixels = new Uint8Array(1200 * 1200 * 3);
  const picks = randomBytes(1200 * 1200);
  for (let pixel = 0; pixel < 1200 * 1200; pixel++) {
    const shade = (picks[pixel] ?? 0) % 64;
    pixels.set([shade * 4, 255 - shade * 4, 128], pixel * 3);
  }
  const doc = await PDFDocument.create();
  const image = doc.context.register(
    doc.context.stream(deflateSync(pixels), {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 1200,
      Height: 1200,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      Filter: 'FlateDecode',
    }),
  );
  doc.addPage([300, 300]).node.setXObject(PDFName.of('Im0'), image);
  return Buffer.from(await doc.save());
}

const imageFilters = async (bytes: Uint8Array) =>
  (await PDFDocument.load(bytes)).context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .filter((object): object is PDFRawStream => object instanceof PDFRawStream)
    .filter((object) => object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))
    .map((object) => object.dict.get(PDFName.of('Filter'))?.toString());

test('keeps a chart lossless when shrinking, unless told otherwise', async ({ page }) => {
  const original = await chartPdf();
  await page
    .locator('[data-ref="input"]')
    .setInputFiles({ name: 'chart.pdf', mimeType: 'application/pdf', buffer: original });
  await expect(page.getByText('1 file · 1 page')).toBeVisible();
  await page.getByLabel('Make it smaller').check();
  const sharp = page.getByRole('checkbox', { name: 'Keep diagrams and screenshots sharp' });
  await expect(sharp).toBeChecked();
  const save = async () => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Save PDF' }).click(),
    ]);
    return readFile(await download.path());
  };
  const sharpFile = await save();
  expect(await imageFilters(sharpFile)).toEqual(['/FlateDecode']);
  expect(sharpFile.length).toBeLessThan(original.length / 2);
  await sharp.uncheck();
  expect(await imageFilters(await save())).toEqual(['/DCTDecode']);
});
