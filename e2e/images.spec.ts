import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { makePng } from '../src/lib/pdf/test-utils';
import { expect, pdfFile, readPdf, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

const input = (page: Page) => page.locator('[data-ref="input"]');
const png = (name: string, width: number, height: number) => ({
  name,
  mimeType: 'image/png',
  buffer: Buffer.from(makePng(width, height)),
});

async function save(page: Page, button: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button }).click(),
  ]);
  return readPdf(await readFile(await download.path()));
}

test('merges an image with a PDF, the image on an A4 page', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), png('photo.png', 40, 30)]);
  await expect(page.getByText('2 files · 3 pages')).toBeVisible();
  await expect(page.getByLabel('Page size: photo.png')).toHaveValue('a4');
  const merged = await save(page, 'Merge PDFs');
  expect(merged.widths.map(Math.round)).toEqual([100, 101, 842]); // wide image: landscape A4
});

test('makes the page the size of the image when asked', async ({ page }) => {
  await input(page).setInputFiles([png('photo.png', 40, 60)]);
  await page.getByLabel('Page size: photo.png').selectOption('image');
  await expect(page.getByText('1 file · 1 page')).toBeVisible();
  await expect(page.getByLabel('Output file name')).toHaveAttribute(
    'placeholder',
    'photo-edited.pdf',
  );
  const saved = await save(page, 'Save PDF');
  expect(saved.widths).toEqual([30]); // 40 px at 96 dpi
});

test('reads WebP images through the browser', async ({ page }) => {
  const webp = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(20, 10);
    const context = canvas.getContext('2d');
    if (context) context.fillRect(0, 0, 20, 10);
    const blob = await canvas.convertToBlob({ type: 'image/webp' });
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  await input(page).setInputFiles([
    { name: 'pic.webp', mimeType: 'image/webp', buffer: Buffer.from(webp) },
  ]);
  await page.getByLabel('Page size: pic.webp').selectOption('image');
  await expect(page.getByLabel('Page size: pic.webp')).toHaveValue('image');
  const saved = await save(page, 'Save PDF');
  expect(saved.widths).toEqual([15]);
});

test('explains images this browser can’t read', async ({ page }) => {
  const heic = Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from('ftypheic'),
    Buffer.alloc(16),
  ]);
  await input(page).setInputFiles([
    { name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: heic },
  ]);
  await expect(page.locator('[data-ref="list"] > li')).toContainText(
    'This browser can’t read HEIC images. Convert them to JPEG first.',
  );
});
