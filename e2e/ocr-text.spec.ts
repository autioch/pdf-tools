import { readFile } from 'node:fs/promises';
import { PDFDocument, degrees } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { expect, openDetails, test } from './fixtures';

const rows = (page: Page) => page.getByRole('list', { name: 'Files' }).getByRole('listitem');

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

test('saves the text it reads from a scan as a text file', async ({ page }) => {
  test.slow(); // The OCR engine and language data are a few MB, and reading a page takes seconds.
  await page.goto('/');
  const pdf = await scannedPdf(await scanImage(page));
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([{ name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf }]);
  await expect(page.getByText('1 file · 1 page')).toBeVisible();
  await page.getByLabel('Text (.txt)').check();
  await openDetails(page, 'scan.pdf');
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
