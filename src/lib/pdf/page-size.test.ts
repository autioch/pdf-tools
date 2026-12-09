import {
  degrees,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  rgb,
  StandardFonts,
} from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs } from './index';
import { placedText, renderPage } from './testing/pdfjs';

const A4_SHORT = 595.28;
const A4_LONG = 841.89;
const A4 = [A4_SHORT, A4_LONG];
const A4_LANDSCAPE = [A4_LONG, A4_SHORT];

/** Each page's shown size, and the rectangle of its first annotation. */
async function pages(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const { width, height } = page.getCropBox();
    const turned = page.getRotation().angle % 180 !== 0;
    const annot = page.node.Annots()?.lookup(0);
    const rect = annot instanceof PDFDict ? annot.lookup(PDFName.of('Rect')) : undefined;
    return {
      shown: (turned ? [height, width] : [width, height]).map((n) => Math.round(n * 100) / 100),
      rect: rect instanceof PDFArray ? rect.asArray().map((n) => Number(n.toString())) : undefined,
    };
  });
}

function addLink(doc: PDFDocument, page: ReturnType<PDFDocument['addPage']>) {
  const link = doc.context.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: [10, 10, 50, 30],
    A: { S: 'URI', URI: 'https://example.com/' },
  });
  page.node.set(PDFName.of('Annots'), doc.context.obj([doc.context.register(link)]));
}

describe('fitting pages to a paper size', () => {
  it('gives each page the size in the orientation it is shown in', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]); // Letter, portrait
    doc.addPage([800, 400]); // landscape
    doc.addPage([300, 200]).setRotation(degrees(90)); // shown portrait
    const cropped = doc.addPage([600, 600]);
    cropped.setCropBox(0, 0, 600, 300); // shown landscape
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await doc.save() }], {
      pageSize: 'a4',
    });
    expect((await pages(bytes)).map((page) => page.shown)).toEqual([
      A4,
      A4_LANDSCAPE,
      A4,
      A4_LANDSCAPE,
    ]);
  });

  it('scales and centers the content, and moves links with it', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('X', { x: 30, y: 30, size: 10, font });
    addLink(doc, page);
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await doc.save() }], {
      pageSize: 'a4',
    });
    // Landscape A4: the width limits, so the scale is 841.89 / 300 and the rest is split above
    // and below.
    const scale = A4_LONG / 300;
    const dy = (A4_SHORT - 200 * scale) / 2;
    const { items } = await placedText(bytes, 0);
    expect(items[0]?.left).toBeCloseTo(30 * scale, 1);
    expect(items[0]?.bottom).toBeCloseTo(30 * scale + dy, 1);
    const [fitted] = await pages(bytes);
    const want = [10 * scale, 10 * scale + dy, 50 * scale, 30 * scale + dy];
    fitted?.rect?.forEach((value, index) => expect(value).toBeCloseTo(want[index] ?? 0, 2));
  });

  it('leaves pages that are already that size alone', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    addLink(doc, page);
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await doc.save() }], {
      pageSize: 'a4',
    });
    expect(await pages(bytes)).toEqual([{ shown: [595, 842], rect: [10, 10, 50, 30] }]);
  });

  it('keeps what was outside the crop box hidden', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 300]);
    page.drawRectangle({ x: 0, y: 0, width: 300, height: 300, color: rgb(0, 0, 0) });
    page.setCropBox(100, 100, 100, 100);
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await doc.save() }], {
      pageSize: 'letter',
    });
    const { width, height, data } = await renderPage(bytes, 0, { scale: 0.25 });
    const red = (x: number, y: number) => data[(y * width + x) * 4] ?? -1;
    expect(red(Math.floor(width / 2), Math.floor(height / 2))).toBeLessThan(50); // the square
    expect(red(Math.floor(width / 2), 2)).toBeGreaterThan(200); // the margin above it
  });

  it('puts page numbers on the new paper, not on the scaled content', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([100, 100]);
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await doc.save() }], {
      pageSize: 'a4',
      pageNumbers: 'bottom-right',
    });
    const { items } = await placedText(bytes, 0);
    expect(items[0]).toMatchObject({ text: '1', upright: true });
    expect(items[0]?.right).toBeCloseTo(24, 0);
    expect(items[0]?.bottom).toBeCloseTo(24, 0);
  });
});
