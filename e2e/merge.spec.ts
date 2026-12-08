import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { makeEncryptedPdf, makeHostilePdf, pdfText } from '../src/lib/pdf/test-utils';
import { expect, pdfFile, readPdf, test } from './fixtures';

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
  await expect(rows(page).nth(1)).toContainText('This doesn’t look like a PDF.');
  await expect(page.getByRole('status')).toContainText('Files with errors will be skipped.');
  // One good file is left, so the tool saves it on its own.
  await expect(page.getByRole('button', { name: 'Save PDF' })).toBeEnabled();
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

test('shows details for each file: text excerpt, facts, size and warnings', async ({ page }) => {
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
  await expect(card.getByText('Has form fields')).toBeVisible();
  const fact = (label: string) => card.locator('dt', { hasText: label }).locator('+ dd');
  await expect(fact('Title')).toHaveText('Application');
  await expect(fact('Author')).toHaveText('—');
  await expect(fact('Format')).toHaveText('PDF 1.7');
  await expect(card.getByText('What takes up space')).toBeVisible();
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
