import { PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, splitPdf } from './index';
import { makePdf } from './test-utils';

async function packet(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  const stream = doc.context.lookup(doc.catalog.get(PDFName.of('Metadata')));
  if (!(stream instanceof PDFRawStream)) throw new Error('no XMP stream');
  return new TextDecoder().decode(stream.contents);
}

describe('title and author', () => {
  it('writes both to the document info and to XMP, escaped', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await makePdf(1) }], {
      title: 'Tom & Jerry <1>',
      author: 'Zoë',
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getTitle()).toBe('Tom & Jerry <1>');
    expect(doc.getAuthor()).toBe('Zoë');
    const xml = await packet(bytes);
    expect(xml).toContain('<rdf:li xml:lang="x-default">Tom &amp; Jerry &lt;1&gt;</rdf:li>');
    expect(xml).toContain('<dc:creator><rdf:Seq><rdf:li>Zoë</rdf:li></rdf:Seq></dc:creator>');
    expect(xml).toContain('<pdf:Producer>pdf.jakub.page</pdf:Producer>');
  });

  it('leaves the author out when there is none', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await makePdf(1) }], {
      title: 'Report',
    });
    expect((await PDFDocument.load(bytes)).getAuthor()).toBeUndefined();
    expect(await packet(bytes)).not.toContain('dc:creator');
  });

  it('numbers the title of each split part, from the given first part', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await makePdf(3) },
      parts: [[0], [1, 2]],
      title: 'Scan',
      firstPart: 3,
      author: 'Ann',
    });
    const docs = await Promise.all(files.map((file) => PDFDocument.load(file)));
    expect(docs.map((doc) => doc.getTitle())).toEqual(['Scan (part 3)', 'Scan (part 4)']);
    expect(docs.map((doc) => doc.getAuthor())).toEqual(['Ann', 'Ann']);
  });

  it('gives split parts no title unless one is set', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await makePdf(2) },
      parts: [[0], [1]],
    });
    const docs = await Promise.all(files.map((file) => PDFDocument.load(file)));
    expect(docs.map((doc) => doc.getTitle())).toEqual([undefined, undefined]);
  });
});
