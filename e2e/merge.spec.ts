import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import {
  makeEncryptedPdf,
  makeHostilePdf,
  makeLimitedPdf,
  makePng,
  pdfText,
} from '../src/lib/pdf/test-utils';
import { createZip } from '../src/lib/files/zip';
import { expect, makePdf, pageTexts, pdfFile, readPdf, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

const input = (page: Page) => page.locator('[data-ref="input"]');
const rows = (page: Page) => page.locator('[data-ref="list"] > li');

test('merges files in the chosen order and downloads the result', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 2), await pdfFile('b.pdf', 3)]);
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByText('2 files · 5 pages')).toBeVisible();

  await page.getByRole('button', { name: 'Move up: b.pdf' }).click();
  await expect(rows(page).first()).toContainText('b.pdf');

  await page.getByLabel('Output file name').fill('combined');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);

  expect(download.suggestedFilename()).toBe('combined.pdf');
  const result = await readPdf(await readFile(await download.path()));
  expect(result.widths).toEqual([100, 101, 102, 100, 101]); // b (3 pages) then a (2 pages)
  expect(result.title).toBe('combined');
  await expect(page.getByRole('status')).toContainText('Done! combined.pdf is in your downloads.');
});

test('flags non-PDF files and skips them', async ({ page }) => {
  await input(page).setInputFiles([
    await pdfFile('a.pdf', 1),
    { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not really a pdf') },
  ]);
  await expect(rows(page).nth(1)).toContainText('This doesn’t look like a PDF or an image.');
  await expect(page.getByRole('status')).toContainText('Files with errors will be skipped.');
  // One good file is left, so the tool saves it on its own.
  await expect(page.getByRole('button', { name: 'Save PDF' })).toBeEnabled();
});

test('explains how to save Office files as PDF instead of failing', async ({ page }) => {
  const docx = createZip([
    { name: '[Content_Types].xml', data: new TextEncoder().encode('<Types/>') },
    { name: 'word/document.xml', data: new TextEncoder().encode('<w:document/>') },
  ]);
  const odp = createZip([
    {
      name: 'mimetype',
      data: new TextEncoder().encode('application/vnd.oasis.opendocument.presentation'),
    },
  ]);
  await input(page).setInputFiles([
    { name: 'letter.docx', mimeType: 'application/octet-stream', buffer: Buffer.from(docx) },
    { name: 'talk.odp', mimeType: 'application/octet-stream', buffer: Buffer.from(odp) },
  ]);
  await expect(rows(page).first()).toContainText('This is a Word document.');
  await expect(rows(page).first()).toContainText('in Word, File › Save As, then choose PDF');
  await expect(rows(page).nth(1)).toContainText('This is an OpenDocument file.');
  await expect(rows(page).nth(1)).toContainText('in LibreOffice, File › Export as PDF');
});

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

test('keeps keyboard focus on the moved row', async ({ page }) => {
  await input(page).setInputFiles([
    await pdfFile('a.pdf', 1),
    await pdfFile('b.pdf', 1),
    await pdfFile('c.pdf', 1),
  ]);
  await expect(rows(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Move down: a.pdf' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Move down: a.pdf' })).toBeFocused();
  await page.keyboard.press('Enter');
  // a.pdf is now last: "down" is disabled, focus falls back to another action on the same row.
  await expect(rows(page).last()).toContainText('a.pdf');
  await expect(page.getByRole('button', { name: 'Move up: a.pdf' })).toBeFocused();
});

test('removes files and clears the list', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 1)]);
  await page.getByRole('button', { name: 'Remove: a.pdf' }).click();
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(rows(page)).toHaveCount(0);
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

test('draws a first-page thumbnail for each file', async ({ page }) => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  // Big text in a standard font: drawing it needs pdf.js's self-hosted font data.
  doc.addPage([200, 260]).drawText('Hi', { x: 20, y: 120, size: 120, font });
  await input(page).setInputFiles([
    { name: 'text.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) },
    { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 nope') },
  ]);

  const thumb = rows(page).first().locator('canvas[data-slot="thumb"]');
  await expect(thumb).toHaveAttribute('data-thumb', 'done', { timeout: 15_000 });
  const inked = await thumb.evaluate((canvas: HTMLCanvasElement) => {
    const copy = new OffscreenCanvas(canvas.width, canvas.height);
    const context = copy.getContext('2d');
    if (!context) return 0;
    context.drawImage(canvas, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if ((data[i] ?? 255) < 128) dark++;
    return dark / (canvas.width * canvas.height);
  });
  expect(inked).toBeGreaterThan(0.05);
  await expect(rows(page).nth(1).locator('canvas[data-slot="thumb"]')).toBeHidden();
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

test('refuses files too big for a browser without reading them', async ({ page }) => {
  // Report a 2 GB size for one file without allocating it.
  await page.evaluate(() => {
    const size = Object.getOwnPropertyDescriptor(Blob.prototype, 'size')?.get;
    Object.defineProperty(Blob.prototype, 'size', {
      get(this: Blob) {
        return this instanceof File && this.name === 'huge.pdf' ? 2 * 1024 ** 3 : size?.call(this);
      },
    });
  });
  await input(page).setInputFiles([await pdfFile('huge.pdf', 1), await pdfFile('ok.pdf', 1)]);
  await expect(rows(page).first()).toContainText(
    '“huge.pdf” is too big to handle in a browser (over 1 GB).',
  );
  await expect(page.getByRole('button', { name: 'Save PDF' })).toBeEnabled();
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

test('opens a password-protected file with its password', async ({ page }) => {
  await input(page).setInputFiles([
    {
      name: 'locked.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await makeEncryptedPdf('secret')),
    },
    await pdfFile('b.pdf', 1),
  ]);
  const locked = rows(page).first();
  await expect(locked).toContainText('Password-protected. Type the password to open it.');
  await expect(page.getByRole('status')).toContainText('“locked.pdf” needs its password');

  const password = page.getByLabel('Password for locked.pdf');
  await password.fill('wrong');
  await password.press('Enter');
  await expect(locked).toContainText('That password didn’t work.');

  await password.fill('secret');
  await locked.getByRole('button', { name: 'Unlock' }).click();
  await expect(locked).toContainText('Opened with your password.');
  await expect(page.getByLabel('Pages to use: locked.pdf')).toBeFocused();
  await expect(page.getByText('2 files · 2 pages')).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Merge PDFs' }).click(),
  ]);
  const result = await readPdf(await readFile(await download.path()));
  expect(result.widths).toEqual([150, 100]);
});

test('shows progress and can cancel a merge, then merges again', async ({ page }) => {
  test.setTimeout(60_000);
  const big = await makePdf(2000);
  await input(page).setInputFiles(
    ['a', 'b', 'c', 'd'].map((name) => ({
      name: `${name}.pdf`,
      mimeType: 'application/pdf',
      buffer: big,
    })),
  );
  const merge = page.getByRole('button', { name: 'Merge PDFs' });
  await expect(merge).toBeEnabled({ timeout: 30_000 });

  let downloaded = false;
  page.on('download', () => (downloaded = true));
  await merge.click();
  // Any file before the last: WebKit on CI can take over 5 s on the first 2000-page file.
  await expect(page.getByText(/Merging file [1-3] of 4…/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('progressbar', { name: 'Progress' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Merging stopped. Nothing was saved.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeHidden();
  await expect(merge).toBeFocused();
  expect(downloaded).toBe(false);

  await page.getByRole('button', { name: 'Clear all' }).click();
  await input(page).setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 2)]);
  await expect(merge).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent('download'), merge.click()]);
  const path = await download.path();
  expect((await readPdf(await readFile(path))).widths).toEqual([100, 100, 101]);
});

test.describe('drag and drop', () => {
  // Room for two whole cards, so both ends of a drag are on screen whatever the browser's fonts.
  test.use({ viewport: { width: 1280, height: 1200 } });
  const names = async (page: Page) =>
    (await rows(page).locator('[data-slot="name"]').allTextContents()).join(',');

  test.beforeEach(async ({ page }) => {
    await input(page).setInputFiles([
      await pdfFile('a.pdf', 1),
      await pdfFile('b.pdf', 1),
      await pdfFile('c.pdf', 1),
    ]);
    await expect(rows(page)).toHaveCount(3);
    // Card heights change once the checks finish and the thumbnails are drawn (a thumbnail
    // takes its page's shape), so measure only after both.
    await expect(page.getByRole('button', { name: 'Merge PDFs' })).toBeEnabled();
    await expect(rows(page).locator('canvas[data-slot="thumb"][data-thumb]')).toHaveCount(3);
  });

  test('reorders files with the mouse', async ({ page }) => {
    const handle = page.getByRole('button', { name: 'Drag to reorder: c.pdf' });
    // Both ends of the drag must be on screen and clear of the edges, where dragging scrolls
    // the page and moves the target. Browsers scroll an element into view differently
    // (Chromium centers it), so place the page explicitly.
    await rows(page)
      .nth(1)
      .evaluate((row) => window.scrollBy(0, row.getBoundingClientRect().top - 100));
    const target = await rows(page).nth(1).boundingBox();
    const box = await handle.boundingBox();
    if (!box || !target) throw new Error('no layout');
    const viewport = page.viewportSize();
    if (viewport && box.y + box.height > viewport.height - 48) throw new Error('handle off screen');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, target.y + target.height / 4, { steps: 10 });
    await page.mouse.up();
    await expect.poll(() => names(page)).toBe('a.pdf,c.pdf,b.pdf');
    await expect(page.locator('[data-ref="announce"]')).toHaveText(
      'Moved c.pdf to position 2 of 3.',
    );
  });

  test('reorders files with touch', async ({ page }) => {
    const handle = page.getByRole('button', { name: 'Drag to reorder: a.pdf' });
    const box = await handle.boundingBox();
    const last = await rows(page).last().boundingBox();
    if (!box || !last) throw new Error('no layout');
    const x = box.x + box.width / 2;
    const touch = { pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0 };
    await handle.dispatchEvent('pointerdown', { ...touch, clientX: x, clientY: box.y + 5 });
    for (const y of [box.y + 20, last.y + last.height / 2, last.y + last.height - 2]) {
      await page.evaluate(
        ([init]) => window.dispatchEvent(new PointerEvent('pointermove', init)),
        [{ ...touch, clientX: x, clientY: y }],
      );
    }
    await page.evaluate(
      ([init]) => window.dispatchEvent(new PointerEvent('pointerup', init)),
      [{ ...touch, clientX: x, clientY: last.y + last.height - 2 }],
    );
    await expect.poll(() => names(page)).toBe('b.pdf,c.pdf,a.pdf');
  });

  test('moves a file with arrow keys on the handle, and Escape cancels a drag', async ({
    page,
  }) => {
    const handle = page.getByRole('button', { name: 'Drag to reorder: a.pdf' });
    await handle.focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => names(page)).toBe('b.pdf,a.pdf,c.pdf');
    await expect(page.getByRole('button', { name: 'Drag to reorder: a.pdf' })).toBeFocused();

    const box = await handle.boundingBox();
    if (!box) throw new Error('no layout');
    await page.mouse.move(box.x + 5, box.y + 5);
    await page.mouse.down();
    await page.mouse.move(box.x + 5, box.y + 200, { steps: 5 });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect.poll(() => names(page)).toBe('b.pdf,a.pdf,c.pdf');
  });
});

test('keeps room for the scrollbar, so adding files doesn’t shift the page', async ({ page }) => {
  // Headless browsers draw overlay scrollbars, so the shift itself can't be seen here.
  const gutter = await page.evaluate(() =>
    CSS.supports('scrollbar-gutter', 'stable')
      ? getComputedStyle(document.documentElement).scrollbarGutter
      : 'stable',
  );
  expect(gutter).toBe('stable');
});

test('looks the same with a dark system theme', async ({ page }) => {
  const colors = () =>
    page.evaluate(() => {
      const { backgroundColor, color } = getComputedStyle(document.body);
      return [backgroundColor, color, getComputedStyle(document.documentElement).colorScheme];
    });
  await input(page).setInputFiles([await pdfFile('a.pdf', 1)]);
  const light = await colors();
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await colors()).toEqual(light);
  expect(light[2]).toBe('light');
});

test('drawing a thumbnail doesn’t move the card', async ({ page }) => {
  // Hold the page renderer back so the card can be measured before its thumbnail is drawn.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/render-worker-*.js', async (route) => {
    await held;
    await route.continue();
  });
  const doc = await PDFDocument.create();
  doc.addPage([842, 595]);
  const landscape = Buffer.from(await doc.save());
  await input(page).setInputFiles([
    { name: 'wide.pdf', mimeType: 'application/pdf', buffer: landscape },
    await pdfFile('tall.pdf', 1),
  ]);
  await expect(rows(page).filter({ hasText: '1 page' })).toHaveCount(2);
  const boxes = () =>
    rows(page).evaluateAll((items) =>
      items.map((row) => {
        const name = row.querySelector('[data-slot="name"]')?.getBoundingClientRect();
        return [Math.round(row.getBoundingClientRect().height), Math.round(name?.left ?? 0)];
      }),
    );
  const before = await boxes();
  release();
  await expect(page.locator('canvas[data-slot="thumb"][data-thumb="done"]')).toHaveCount(2);
  expect(await boxes()).toEqual(before);
});

test('reads files without pdf.js warning about its worker', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await input(page).setInputFiles([await pdfFile('a.pdf', 2)]);
  await expect(rows(page).locator('canvas[data-thumb="done"]')).toHaveCount(1);
  expect(warnings.filter((text) => text.includes('worker'))).toEqual([]);
});
