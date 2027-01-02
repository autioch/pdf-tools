import { readFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { expect, openDetails, test } from './fixtures';

/** A PDF of three pages: two lines with a gap, a two-column table, and nothing. */
async function textPdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage([400, 400]);
  first.drawText('Dear reader,', { x: 40, y: 340, size: 12, font });
  first.drawText('second line', { x: 40, y: 325, size: 12, font });
  first.drawText('New paragraph', { x: 40, y: 280, size: 12, font });
  const second = doc.addPage([400, 400]);
  second.drawText('Paper', { x: 40, y: 340, size: 12, font });
  second.drawText('12', { x: 240, y: 340, size: 12, font });
  doc.addPage([400, 400]);
  return { name: 'letter.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function saveText(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save text' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('letter.txt');
  return readFile(await download.path(), 'utf8');
}

test('saves the text of the chosen pages, keeping lines, gaps and pages', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-ref="input"]').setInputFiles([await textPdf()]);
  await expect(page.getByText('1 file · 3 pages')).toBeVisible();
  await page.getByLabel('Text (.txt)').check();
  await expect(page.getByLabel('Make it smaller')).toBeHidden();

  const text = await saveText(page);
  const [first, second, third] = text.split('\f');
  expect(first).toBe('Dear reader,\nsecond line\n\nNew paragraph\n');
  expect(second).toMatch(/^Paper {10,}12\n$/);
  expect(third).toBe('\n');
  await expect(page.getByRole('status').first()).toHaveText(
    'Done! letter.txt is in your downloads. Page 3 of “letter.pdf” has no text. Turn on “Make the text searchable” to read the text in its picture.',
  );

  await openDetails(page, 'letter.pdf');
  await page.getByLabel('Pages to use: letter.pdf').selectOption('only');
  await page.getByLabel('Page numbers: letter.pdf').fill('2');
  expect((await saveText(page)).split('\f')).toHaveLength(1);
});
