import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, expectAccessible, openDetails, pdfFile, test, unzip } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

const input = (page: Page) => page.locator('[data-ref="input"]');
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

async function save(page: Page, button: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button }).click(),
  ]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

test('saves the chosen pages as JPEG images in a ZIP', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 3), await pdfFile('b.pdf', 1)]);
  await expect(page.getByText('2 files · 4 pages')).toBeVisible();
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(2);
  await page.getByLabel('Pages as images').check();
  await expect(page.getByLabel('Make it smaller')).toBeHidden();
  await expect(page.getByLabel('Image type')).toHaveValue('jpeg');
  await expect(page.getByLabel('Resolution')).toHaveValue('150');
  await expect(page.getByLabel('File name')).toHaveAttribute('placeholder', 'images.zip');
  // PDF-only choices go away: smaller, more settings, signature.
  await expect(page.getByText('More settings')).toBeHidden();
  await openDetails(page, 'a.pdf');
  await expect(page.getByLabel('Add a signature or stamp: a.pdf')).toBeHidden();
  await page.getByLabel('Pages to use: a.pdf').selectOption('except');
  await page.getByLabel('Page numbers: a.pdf').fill('2');
  await expectAccessible(page, 'pages as images');

  const { name, bytes } = await save(page, 'Save images');
  expect(name).toBe('images.zip');
  const entries = unzip(bytes);
  expect([...entries.keys()]).toEqual(['a-p1.jpg', 'a-p3.jpg', 'b-p1.jpg']);
  for (const image of entries.values()) expect(image.subarray(0, 3)).toEqual(JPEG);
  await expect(page.getByRole('status')).toHaveText('Done! images.zip is in your downloads.');
});

test('saves a single page as one PNG, turned as shown', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('report.pdf', 1)]);
  await page.getByLabel('Pages as images').check();
  await page.getByLabel('Image type').selectOption('png');
  await page.getByLabel('Resolution').selectOption('72');
  await expect(page.getByLabel('File name')).toHaveAttribute('placeholder', 'report-p1.png');
  await openDetails(page, 'report.pdf');
  await page.getByRole('button', { name: 'Show pages: report.pdf' }).click();
  await page.getByRole('button', { name: 'Rotate page 1 of report.pdf' }).click();

  const { name, bytes } = await save(page, 'Save image');
  expect(name).toBe('report-p1.png');
  expect(bytes.subarray(0, 4)).toEqual(PNG);
  // The page is 100 × 200 points; at 72 dpi a point is a pixel, and the turn swaps the sides.
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([200, 100]);
});
