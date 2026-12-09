import { test as base, expect } from '@playwright/test';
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
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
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
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
