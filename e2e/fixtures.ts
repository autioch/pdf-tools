import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page, type Request } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';

/** Build a PDF with `pageCount` pages; page N has width 100 + N so order is verifiable. */
export async function makePdf(pageCount: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) doc.addPage([100 + i, 200]);
  return Buffer.from(await doc.save());
}

/** Reads a saved file; `password: ''` opens one that only has an owner password. */
export async function readPdf(bytes: Buffer, password?: string) {
  const doc = await PDFDocument.load(bytes, password === undefined ? {} : { password });
  const encrypted = (await PDFDocument.load(bytes, { ignoreEncryption: true })).isEncrypted;
  return {
    widths: doc.getPages().map((p) => p.getWidth()),
    title: doc.getTitle(),
    author: doc.getAuthor(),
    encrypted,
  };
}

/** The text pdf.js finds on each page, with where each run starts on the page as shown. */
export async function pageTexts(bytes: Buffer) {
  const { getDocument, Util } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: false,
    standardFontDataUrl: `${process.cwd()}/node_modules/pdfjs-dist/standard_fonts/`,
  });
  const doc = await task.promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale: 1 });
    const { items } = await page.getTextContent();
    pages.push(
      items.flatMap((item) => {
        if (!('str' in item) || !item.str.trim()) return [];
        const [, , , , x = 0, y = 0] = Util.transform(viewport.transform, item.transform);
        return [{ text: item.str, right: viewport.width - x - item.width, top: y }];
      }),
    );
  }
  await task.destroy();
  return pages;
}

/** Entries of a stored (uncompressed) ZIP, read through its central directory. */
export function unzip(zip: Buffer): Map<string, Buffer> {
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  const entries = new Map<string, Buffer>();
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const offset = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    const start = offset + 30 + zip.readUInt16LE(offset + 26);
    entries.set(name, zip.subarray(start, start + size));
    at += 46 + nameLength;
  }
  return entries;
}

export const pdfFile = async (name: string, pages: number) => ({
  name,
  mimeType: 'application/pdf',
  buffer: await makePdf(pages),
});

/**
 * Fails the test on any console error (incl. CSP violations) or request
 * leaving the origin — the app must never talk to anything but itself.
 */
export const test = base.extend<{ guard: undefined }>({
  guard: [
    async ({ page, baseURL }, use, testInfo) => {
      const problems: string[] = [];
      // WebKit in CI sometimes never fires `load` (2026-12-11). On a failure, list the requests
      // that never finished, so the log says what the page was waiting for.
      const pending = new Map<Request, string>();
      page.on('request', (request) => pending.set(request, `${request.method()} ${request.url()}`));
      page.on('requestfinished', (request) => pending.delete(request));
      page.on('requestfailed', (request) => pending.delete(request));
      // Chromium logs a page served with status 404 as a console error; the 404 page is one.
      const missingPages = new Set<string>();
      page.on('response', (response) => {
        if (response.status() === 404 && response.request().resourceType() === 'document') {
          missingPages.add(response.url());
        }
      });
      page.on('console', (msg) => {
        if (msg.type() !== 'error' || missingPages.has(msg.location().url)) return;
        problems.push(`console: ${msg.text()}`);
      });
      page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
      page.on('request', (request) => {
        const url = request.url();
        if (
          !url.startsWith(baseURL ?? '') &&
          !url.startsWith('blob:') &&
          !url.startsWith('data:')
        ) {
          problems.push(`external request: ${url}`);
        }
      });
      await use(undefined);
      if (testInfo.status !== testInfo.expectedStatus && pending.size > 0) {
        console.log(
          `Unfinished requests in "${testInfo.title}":\n  ${[...pending.values()].join('\n  ')}`,
        );
      }
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Fails on serious or critical axe issues; minor ones are reviewed by hand. Legacy mode runs the
 * whole check in the page: the default finishes it in a second, blank page, and in CI's Firefox
 * that step sometimes never returned. It only skips cross-origin iframes, and the site has none.
 */
export async function expectAccessible(page: Page, state = page.url()) {
  const { violations } = await new AxeBuilder({ page }).setLegacyMode().analyze();
  const blocking = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${state}: ${v.id} ${v.help}\n` +
        v.nodes.map((n) => `  ${n.target.join(' ')}: ${n.failureSummary ?? ''}`).join('\n'),
    );
  expect(blocking).toEqual([]);
}

/** Open "More settings" in the result panel, where the less common options live. */
export async function openMoreSettings(page: Page): Promise<void> {
  await page.getByText('More settings', { exact: true }).click();
  await expect(page.getByLabel('Page size')).toBeVisible();
}

/** Open a file's details from its line; their code loads the first time. */
export async function openDetails(page: Page, name: string): Promise<void> {
  await page
    .getByRole('button', { name: new RegExp(`^Details: ${name.replace('.', '\\.')}`) })
    .click();
  await expect(page.getByLabel(`Pages to use: ${name}`)).toBeVisible();
}

/** Wait until the service worker is active: the page and its files are cached for offline use. */
export async function offlineReady(page: Page): Promise<void> {
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active !== null, {
    timeout: 15_000,
  });
}

export { expect };
