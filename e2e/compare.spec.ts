import { readFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { expect, expectAccessible, test } from './fixtures';

/** A PDF with one page per text. */
async function textPdf(name: string, texts: readonly string[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of texts) {
    doc.addPage([300, 200]).drawText(text, { x: 20, y: 100, size: 24, font });
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

test('compares each file with the first and saves a report of the differences', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([
      await textPdf('a.pdf', ['Hello', 'Total: 12']),
      await textPdf('b.pdf', ['Hello', 'Total: 13', 'Extra']),
      await textPdf('c.pdf', ['Hello', 'Total: 12']),
    ]);
  await expect(page.getByText('3 files · 7 pages')).toBeVisible();
  await page.getByLabel('Compare with the first file').check();

  await expect(page.getByRole('radio', { name: 'Table' })).toBeChecked();
  const status = page.getByRole('status').first();
  await expect(status).toHaveText('“b.pdf” differs from “a.pdf”. Save the report to see where.');
  const rows = page.getByRole('listitem').filter({ has: page.getByText('Text vs. first file') });
  await expect(rows.nth(0)).toContainText('The first file: the others are compared with it.');
  await expect(rows.nth(1)).toContainText('Text differs on page 2. 1 more page.');
  await expect(rows.nth(1)).toContainText('Looks different on page 2. 1 more page.');
  await expect(rows.nth(2)).toContainText('Same text.');
  await expect(rows.nth(2)).toContainText('Looks the same.');
  await expectAccessible(page, 'compare');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save report' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('comparison.pdf');
  const report = await PDFDocument.load(await readFile(await download.path()));
  // Page 2, which differs, and page 3, which only b.pdf has.
  expect(report.getPageCount()).toBe(2);
  await expect(status).toHaveText('Done! comparison.pdf is in your downloads.');
});

test('says when every file matches the first', async ({ page }) => {
  await page.goto('/');
  await page
    .locator('[data-ref="input"]')
    .setInputFiles([await textPdf('a.pdf', ['Same']), await textPdf('b.pdf', ['Same'])]);
  await expect(page.getByText('2 files · 2 pages')).toBeVisible();
  await page.getByLabel('Compare with the first file').check();
  await expect(page.getByRole('status').first()).toHaveText('Every file matches “a.pdf”.');
  await expect(page.getByRole('button', { name: 'Save report' })).toBeDisabled();
});

/** Whether an element lies inside the file list's box, so it shows without scrolling sideways. */
const insideList = (page: Page, text: string) =>
  page.evaluate((wanted) => {
    const list = document.querySelector('.file-list')?.getBoundingClientRect();
    const cell = [...document.querySelectorAll('[data-col^="compare"]')].find((element) =>
      element.textContent.includes(wanted),
    );
    const box = cell?.getBoundingClientRect();
    return Boolean(list && box && box.left >= list.left && box.right <= list.right);
  }, text);

for (const [name, viewport] of [
  ['laptop', { width: 1366, height: 900 }],
  ['phone', { width: 390, height: 844 }],
] as const) {
  test(`shows the results without scrolling sideways (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page
      .locator('[data-ref="input"]')
      .setInputFiles([await textPdf('a.pdf', ['One']), await textPdf('b.pdf', ['Two'])]);
    await expect(page.getByText('2 files · 2 pages')).toBeVisible();
    await page.getByLabel('Compare with the first file').check();
    await expect(page.getByRole('status').first()).toHaveText(
      '“b.pdf” differs from “a.pdf”. Save the report to see where.',
    );
    expect(await insideList(page, 'Text differs on page 1.')).toBe(true);
    expect(await insideList(page, 'Looks different on page 1.')).toBe(true);
  });
}
