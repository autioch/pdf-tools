import { readFile } from 'node:fs/promises';
import { PDFDocument } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { expect, expectAccessible, pdfFile, test, openMoreSettings } from './fixtures';

const MM = 72 / 25.4;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-ref="input"]').setInputFiles([await pdfFile('a.pdf', 2)]);
  await expect(page.getByText('1 file · 2 pages')).toBeVisible();
  await openMoreSettings(page);
});

async function boxes(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save PDF' }).click(),
  ]);
  const doc = await PDFDocument.load(await readFile(await download.path()));
  return doc.getPages().map((p) => ({ media: p.getMediaBox(), crop: p.getCropBox() }));
}

test('adds a white margin and keeps the page size', async ({ page }) => {
  const mode = page.getByLabel('Margins');
  await mode.selectOption('add');
  await expect(mode).toHaveAccessibleDescription(/Pages keep their size/);
  const width = page.getByLabel('Margin on every side, in mm');
  await width.fill('abc');
  await expect(mode).toHaveAccessibleDescription(/Type a margin from 0 to 100 mm/);
  await expect(page.getByRole('button', { name: 'Save PDF' })).toBeDisabled();
  await expect(page.getByRole('status').first()).toHaveText('Check the margin width.');
  await width.fill('5');
  await expectAccessible(page, 'margin options');

  const [first, second] = await boxes(page);
  expect(first?.media).toMatchObject({ x: 0, y: 0, width: 100, height: 200 });
  expect(second?.media).toMatchObject({ width: 101, height: 200 });
});

test('trims each side by its own width', async ({ page }) => {
  await page.getByLabel('Margins').selectOption('trim');
  await page.getByLabel('Set each side').check();
  await expect(page.getByLabel('Margin on every side, in mm')).toBeHidden();
  await page.getByLabel('Left margin, in mm').fill('10');
  await page.getByLabel('Top margin, in mm').fill('0');
  await page.getByLabel('Right margin, in mm').fill('0');
  await page.getByLabel('Bottom margin, in mm').fill('7,5');

  const [first] = await boxes(page);
  expect(first?.media).toMatchObject({ width: 100, height: 200 });
  expect(first?.crop.x).toBeCloseTo(10 * MM);
  expect(first?.crop.y).toBeCloseTo(7.5 * MM);
  expect(first?.crop.width).toBeCloseTo(100 - 10 * MM);
  expect(first?.crop.height).toBeCloseTo(200 - 7.5 * MM);
});
