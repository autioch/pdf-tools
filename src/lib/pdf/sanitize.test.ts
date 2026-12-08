import { PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs } from './index';
import { makeHostilePdf, makePdf, pdfText } from './test-utils';

describe('active content in merged output', () => {
  it('removes scripts, launch and submit actions, field scripts and attachments', async () => {
    const { bytes, report } = await mergePdfs([{ name: 'bad.pdf', bytes: await makeHostilePdf() }]);
    const text = await pdfText(bytes);

    for (const marker of [
      '/JavaScript',
      '/JS',
      '/Launch',
      '/SubmitForm',
      '/FileAttachment',
      '/AA',
    ]) {
      expect(text, marker).not.toContain(marker);
    }
    expect(text).not.toContain('/OpenAction');
    expect(report).toEqual({ scripts: 3, launches: 1, submits: 1, attachments: 1, other: 0 });
  });

  it('keeps web links, in-document jumps and the page itself', async () => {
    const { bytes } = await mergePdfs([{ name: 'bad.pdf', bytes: await makeHostilePdf() }]);
    const text = await pdfText(bytes);
    expect(text).toContain('/URI');
    expect(text).toContain('https://example.com/');
    expect(text).toContain('/GoTo');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    // Launch link loses its action but stays; the attachment annotation is gone.
    expect(doc.getPage(0).node.Annots()?.size()).toBe(6);
  });

  it('reports nothing for clean files', async () => {
    const { report } = await mergePdfs([{ name: 'a.pdf', bytes: await makePdf(2) }]);
    expect(Object.values(report).every((count) => count === 0)).toBe(true);
  });
});
