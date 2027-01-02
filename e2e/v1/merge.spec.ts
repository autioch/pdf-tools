import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { makeHostilePdf, makeLimitedPdf, makePng, pdfText } from '../../src/lib/pdf/test-utils';
import { expect, pageTexts, pdfFile, readPdf, test } from '../fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

const input = (page: Page) => page.locator('[data-ref="input"]');
const rows = (page: Page) => page.locator('[data-ref="list"] > li');

test('merges only the chosen pages of each file', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 4), await pdfFile('b.pdf', 3)]);
  await expect(page.getByText('2 files · 7 pages')).toBeVisible();

  await page.getByLabel('Pages to use: a.pdf').selectOption({ label: 'Only these pages' });
  await page.getByLabel('Page numbers: a.pdf').fill('3, 2');
  await expect(rows(page).first()).toContainText('Keeping 2 of 4 pages: 2–3');

  await page.getByLabel('Pages to use: b.pdf').selectOption({ label: 'All except these pages' });
  await page.getByLabel('Page numbers: b.pdf').fill('1');
  await expect(page.getByText('2 files · 4 pages')).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const result = await readPdf(await readFile(await download.path()));
  expect(result.widths).toEqual([101, 102, 101, 102]);
});

test('saves chosen pages from a single file and explains mistakes', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('report.pdf', 5)]);
  const save = page.getByRole('button', { name: 'Save PDF' });
  await expect(save).toBeEnabled();
  await expect(page.getByLabel('Output file name')).toHaveAttribute(
    'placeholder',
    'report-edited.pdf',
  );

  await page.getByLabel('Pages to use: report.pdf').selectOption('only');
  const numbers = page.getByLabel('Page numbers: report.pdf');
  await numbers.fill('2, 9');
  await expect(rows(page).first()).toContainText('There’s no page 9: this file has 5 pages.');
  await expect(numbers).toHaveAttribute('aria-invalid', 'true');
  await expect(save).toBeDisabled();
  await expect(page.getByRole('status')).toContainText('Check the pages for “report.pdf”.');

  await numbers.fill('2, 4-');
  await expect(save).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(download.suggestedFilename()).toBe('report-edited.pdf');
  const result = await readPdf(await readFile(await download.path()));
  expect(result.widths).toEqual([101, 103, 104]);
});

test('shows details for each file: text excerpt, facts and size', async ({ page }) => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage([595.28, 841.89]);
  first.drawText('Application form 2026', { x: 50, y: 800, font });
  doc.getForm().createTextField('name').addToPage(first, { x: 50, y: 700 });
  doc.setTitle('Application');
  await input(page).setInputFiles([
    { name: 'form.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) },
  ]);

  const card = rows(page).first();
  await expect(card.getByText('“Application form 2026”')).toBeVisible();
  await expect(card.getByText('1 page · A4 ·')).toBeVisible();
  // Form fields carry over, so they get no warning.
  await expect(card.getByText('Has form fields')).toHaveCount(0);
  const fact = (label: string) => card.locator('dt', { hasText: label }).locator('+ dd');
  await expect(fact('Title')).toHaveText('Application');
  await expect(fact('Author')).toHaveText('—');
  await expect(fact('Format')).toHaveText('PDF 1.7');
  await expect(fact('Interactive')).toHaveText('1 form field');
  await expect(card.getByText('What takes up space')).toBeVisible();
  await expect(card.getByText(/^Structure & other [\d.]+ (B|KB)$/)).toBeVisible();
  // Parts a file doesn't have stay out of the list.
  await expect(card.getByText(/^Attachments/)).toBeHidden();
});

test('draws thumbnails and tiles of pages that hold images, like scans', async ({ page }) => {
  const doc = await PDFDocument.create();
  // Large, like a scan: pdf.js shrinks big images through scratch canvases of its own.
  const image = await doc.embedPng(makePng(1200, 1200, 0x20));
  doc.addPage([200, 200]).drawImage(image, { x: 0, y: 0, width: 200, height: 200 });
  await input(page).setInputFiles([
    { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) },
  ]);
  const thumb = page.locator('canvas[data-slot="thumb"]');
  await expect(thumb).toHaveAttribute('data-thumb', 'done');
  await page.getByRole('button', { name: 'Show pages: scan.pdf' }).click();
  const tile = page.locator('[data-page="1"] canvas');
  for (const canvas of [thumb, tile]) {
    await expect
      .poll(() =>
        canvas.evaluate((element: HTMLCanvasElement) => {
          if (element.width === 0) return 255;
          const copy = new OffscreenCanvas(element.width, element.height);
          const context = copy.getContext('2d');
          context?.drawImage(element, 0, 0);
          const middle = context?.getImageData(element.width / 2, element.height / 2, 1, 1);
          return middle?.data[0] ?? 255;
        }),
      )
      .toBeLessThan(0x40);
  }
});

test('picks pages from the page grid, in sync with the typed ranges', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 4)]);
  const show = page.getByRole('button', { name: 'Show pages: a.pdf' });
  await show.click();
  await expect(page.getByRole('button', { name: 'Hide pages: a.pdf' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  const tile = (n: number) => page.getByRole('checkbox', { name: `Page ${n} of a.pdf` });
  await expect(tile(4)).toBeChecked();
  await expect(page.locator('canvas[data-slot="tile-image"][width="176"]').first()).toBeVisible();

  // Unticking a page while all pages are used leaves just that one out.
  await tile(4).uncheck();
  await expect(page.getByLabel('Pages to use: a.pdf')).toHaveValue('except');
  await expect(page.getByLabel('Page numbers: a.pdf')).toHaveValue('4');

  await page.getByLabel('Pages to use: a.pdf').selectOption('only');
  await page.getByLabel('Page numbers: a.pdf').fill('');
  await tile(2).check();
  await tile(3).check();
  await expect(page.getByLabel('Page numbers: a.pdf')).toHaveValue('2–3');

  await page.getByLabel('Page numbers: a.pdf').fill('1');
  await expect(tile(1)).toBeChecked();
  await expect(tile(2)).not.toBeChecked();

  await page.getByRole('button', { name: 'Hide pages: a.pdf' }).click();
  await expect(tile(1)).toBeHidden();
});

test('keeps pages in the order typed when asked', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 3)]);
  await page.getByLabel('Pages to use: a.pdf').selectOption('only');
  await page.getByLabel('Page numbers: a.pdf').fill('3, 1, 3');
  await page.getByLabel('Keep the order I type: a.pdf').check();
  await expect(page.getByText('3 pages, in this order: 3, 1, 3')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save PDF' }).click(),
  ]);
  expect((await readPdf(await readFile(await download.path()))).widths).toEqual([102, 100, 102]);
});

test('adds a blank page where “blank” is typed', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 3)]);
  await page.getByLabel('Pages to use: a.pdf').selectOption('only');
  await page.getByLabel('Keep the order I type: a.pdf').check();
  await expect(page.getByText('“blank” adds an empty page')).toBeVisible();
  await page.getByLabel('Page numbers: a.pdf').fill('2, blank, 1');
  await expect(page.getByText('3 pages, in this order: 2, blank, 1')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save PDF' }).click(),
  ]);
  // The blank page takes the size of the page before it.
  expect((await readPdf(await readFile(await download.path()))).widths).toEqual([101, 101, 100]);
});

test('duplicates a card with its settings, for pages of one file around another', async ({
  page,
}) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 3), await pdfFile('b.pdf', 1)]);
  await page.getByLabel('Pages to use: a.pdf').selectOption('only');
  await page.getByLabel('Page numbers: a.pdf').fill('1–2');
  await page.getByRole('button', { name: 'Duplicate: a.pdf' }).click();
  await expect(page.getByText('3 files · 5 pages')).toBeVisible();
  const pages = page.getByLabel('Page numbers: a.pdf');
  await expect(pages.nth(1)).toHaveValue('1–2');
  await pages.nth(1).fill('3');
  // The copy sits after the original: move it below b.pdf.
  await page.getByRole('button', { name: 'Move down: a.pdf' }).nth(1).click();
  await expect(page.getByText('3 files · 4 pages')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  expect((await readPdf(await readFile(await download.path()))).widths).toEqual([
    100, 101, 100, 102,
  ]);
});

test('rotates pages picked in the page grid', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 3)]);
  await page.getByRole('button', { name: 'Show pages: a.pdf' }).click();
  const rotate = page.getByRole('button', { name: 'Rotate page 2 of a.pdf' });
  await rotate.click();
  await rotate.click();
  await page.getByRole('button', { name: 'Rotate page 3 of a.pdf' }).click();
  const image = page.locator('[data-page="2"] canvas');
  await expect(image).toHaveCSS('transform', /matrix\(-1, .*0, -1/);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save PDF' }).click(),
  ]);
  const doc = await PDFDocument.load(await readFile(await download.path()));
  expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([0, 180, 90]);
});

test('leaves scripts, launch actions and attachments out of the merged file', async ({ page }) => {
  await input(page).setInputFiles([
    {
      name: 'hostile.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await makeHostilePdf()),
    },
    await pdfFile('b.pdf', 1),
  ]);
  await expect(rows(page).first()).toContainText('Has scripts. They’ll be removed');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const text = await pdfText(await readFile(await download.path()));
  for (const marker of ['/JavaScript', '/Launch', '/SubmitForm', '/FileAttachment', '/AA']) {
    expect(text).not.toContain(marker);
  }
  expect(text).toContain('https://example.com/');
  await expect(page.getByRole('status')).toContainText(
    'Left out for safety: 3 scripts, 1 attached file and 2 risky links or buttons.',
  );
});

for (const algorithm of ['AES-256', 'RC4-128'] as const) {
  test(`opens a file whose password only limits editing, like a bank statement (${algorithm})`, async ({
    page,
  }) => {
    await input(page).setInputFiles([
      {
        name: 'statement.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from(await makeLimitedPdf(2, algorithm)),
      },
      await pdfFile('b.pdf', 1),
    ]);
    const card = rows(page).first();
    await expect(card).toContainText('Opens without a password, but its owner doesn’t allow');
    await expect(card).toContainText('Page 1 Page 2');
    await expect(page.getByLabel('Password for statement.pdf')).toBeHidden();
    await expect(card.locator('canvas[data-slot="thumb"]')).toHaveAttribute('data-thumb', 'done');
    await expect(page.getByText('2 files · 3 pages')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Merge PDFs' }).click(),
    ]);
    await expect(page.getByRole('status')).toContainText('keeps the limits on printing');
    const bytes = await readFile(await download.path());
    expect(await readPdf(bytes, '')).toMatchObject({ widths: [150, 151, 100], encrypted: true });
  });
}

test('removes the restrictions only when asked', async ({ page }) => {
  const remove = page.getByRole('checkbox', { name: /Remove the restrictions/ });
  await input(page).setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 1)]);
  await expect(page.getByText('2 files · 2 pages')).toBeVisible();
  await expect(remove).toBeHidden();

  await input(page).setInputFiles([
    {
      name: 'statement.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await makeLimitedPdf(1)),
    },
  ]);
  await expect(remove).toBeVisible();
  await remove.check();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  await expect(page.getByRole('status')).not.toContainText('keeps the limits');
  const bytes = await readFile(await download.path());
  expect(await readPdf(bytes)).toMatchObject({ widths: [100, 100, 150], encrypted: false });
});

test('stores the title and author typed for the merged file', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 1)]);
  const title = page.getByLabel('Title', { exact: true });
  await expect(title).toHaveAttribute('placeholder', 'merged');
  await page.getByLabel('Output file name').fill('report.pdf');
  await expect(title).toHaveAttribute('placeholder', 'report');
  await title.fill('Annual report 2026');
  await page.getByLabel('Author', { exact: true }).fill('Zoë Smith');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const saved = await readPdf(await readFile(await download.path()));
  expect(saved).toMatchObject({ title: 'Annual report 2026', author: 'Zoë Smith' });
});

test('numbers the pages of the result where asked', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
  await expect(page.getByText('2 files · 3 pages')).toBeVisible();
  const where = page.getByLabel('Where to put the page numbers');
  await expect(where).toBeHidden();
  await page.getByLabel('Add page numbers').check();
  await where.selectOption('Top right');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const pages = await pageTexts(await readFile(await download.path()));
  expect(pages.map((items) => items.map((item) => item.text))).toEqual([['1'], ['2'], ['3']]);
  for (const [number] of pages) {
    expect(number?.right).toBeCloseTo(24, 0);
    expect(number?.top).toBeLessThan(40);
  }
});

test('fits every page to the chosen paper size', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 1)]);
  await expect(page.getByText('2 files · 3 pages')).toBeVisible();
  await page.getByLabel('Page size', { exact: true }).selectOption('A4');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const doc = await PDFDocument.load(await readFile(await download.path()));
  expect(doc.getPages().map((p) => [p.getWidth(), p.getHeight()])).toEqual(
    Array.from({ length: 3 }, () => [595.28, 841.89]),
  );
});

test('says which page sizes the result keeps until a paper size is chosen', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 1)]);
  const select = page.getByLabel('Page size', { exact: true });
  await expect(select).toHaveAccessibleDescription(
    'Pages keep their size, 35 × 71 mm. Choose A4 or Letter to change it.',
  );
  await select.selectOption('A4');
  await expect(page.getByText('Pages keep their size')).toBeHidden();
});
