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
  const merged = await save(page, 'Merge PDFs');
  expect(merged.widths.map(Math.round)).toEqual([100, 101, 842]); // wide image: landscape A4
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

test('explains a damaged TIFF file', async ({ page }) => {
  await input(page).setInputFiles([
    { name: 'broken.tif', mimeType: 'image/tiff', buffer: Buffer.from('II*\0\x08\0\0\0\xff\xff') },
  ]);
  await expect(page.getByText('Couldn’t read the TIFF image “broken.tif”.')).toBeVisible();
});
