import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { makeEncryptedPdf } from '../src/lib/pdf/test-utils';
import { createZip } from '../src/lib/files/zip';
import { expect, makePdf, pdfFile, readPdf, test } from './fixtures';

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

  await page.getByLabel('File name').fill('combined');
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

test('removes a file at once and puts it back with Undo', async ({ page }) => {
  await input(page).setInputFiles([
    await pdfFile('a.pdf', 1),
    await pdfFile('b.pdf', 2),
    await pdfFile('c.pdf', 1),
  ]);
  await page.getByRole('button', { name: 'Remove: b.pdf' }).click();
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByText('Removed “b.pdf”.')).toBeVisible();
  // Focus moves to the same button on the line that took its place.
  await expect(page.getByRole('button', { name: 'Remove: c.pdf' })).toBeFocused();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(rows(page)).toHaveText([/a\.pdf/, /b\.pdf/, /c\.pdf/]);
  await expect(page.getByText('Removed “b.pdf”.')).toBeHidden();
  await expect(rows(page).nth(1).locator('canvas[data-slot="thumb"]')).toHaveAttribute(
    'data-thumb',
    'done',
  );
});

test('clears the list and puts every file back with Undo', async ({ page }) => {
  await input(page).setInputFiles([await pdfFile('a.pdf', 1), await pdfFile('b.pdf', 1)]);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText('Removed 2 files.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
  await expect(page.getByText('Drop PDF files or images here')).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('2 files · 2 pages')).toBeVisible();
  // Adding files is a new step: the offer to undo goes.
  await page.getByRole('button', { name: 'Remove: a.pdf' }).click();
  await input(page).setInputFiles([await pdfFile('c.pdf', 1)]);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden();
});

test('shrinks the adding area to a line under the files', async ({ page }) => {
  const area = page.locator('[data-ref="dropzone"]');
  await expect(area).toContainText('Drop PDF files or images here');
  await input(page).setInputFiles([await pdfFile('a.pdf', 1)]);
  await expect(area.getByText('Add more files')).toBeVisible();
  await expect(area.getByText('Drop PDF files or images here')).toBeHidden();
  const list = await page.locator('[data-ref="list"]').boundingBox();
  const line = await area.boundingBox();
  expect(line && list && line.y > list.y).toBe(true);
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
  await expect(locked).toContainText('Needs its password to open.');
  await expect(page.getByRole('status')).toContainText('“locked.pdf” needs its password');

  const password = page.getByLabel('Password for locked.pdf');
  await password.fill('wrong');
  await password.press('Enter');
  await expect(locked).toContainText('That password didn’t work.');

  await password.fill('secret');
  await locked.getByRole('button', { name: 'Open' }).click();
  await expect(locked).toContainText('opened with your password');
  await expect(page.getByRole('button', { name: 'Remove: locked.pdf' })).toBeFocused();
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
