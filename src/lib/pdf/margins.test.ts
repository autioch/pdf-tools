import {
  degrees,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
} from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, type Margins } from './index';

const MM = 72 / 25.4;

async function page(width: number, height: number, rotate = 0): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const added = doc.addPage([width, height]);
  added.setRotation(degrees(rotate));
  added.drawText('Hello', { x: 10, y: 10, size: 12 });
  const link = doc.context.register(
    doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, width, height] }),
  );
  added.node.set(PDFName.of('Annots'), doc.context.obj([link]));
  return doc.save();
}

async function apply(bytes: Uint8Array, margins: Margins) {
  const { bytes: out } = await mergePdfs([{ name: 'a.pdf', bytes }], { margins });
  const doc = await PDFDocument.load(out);
  const result = doc.getPage(0);
  const contents = result.node.Contents();
  const first = contents instanceof PDFArray ? doc.context.lookup(contents.get(0)) : contents;
  const start =
    first instanceof PDFRawStream
      ? new TextDecoder().decode(decodePDFRawStream(first).decode())
      : '';
  const annot = doc.context.lookup(result.node.Annots()?.get(0));
  const rect =
    annot instanceof PDFDict
      ? annot.lookup(PDFName.of('Rect'), PDFArray).asArray().map(String)
      : [];
  return { result, start, rect };
}

const sides = (mode: Margins['mode'], top: number, right = top, bottom = top, left = right) => ({
  mode,
  top,
  right,
  bottom,
  left,
});

describe('adding a margin', () => {
  it('keeps the page size and shrinks the content into the room left, centered', async () => {
    const { result, start, rect } = await apply(await page(200, 100), sides('add', 10));
    expect([result.getWidth(), result.getHeight()]).toEqual([200, 100]);
    // Height limits: 80 / 100 = 0.8; 160 wide in 180 of room leaves 10 on each side of it.
    expect(start).toContain('0.8 0 0 0.8 20 10 cm');
    expect(rect).toEqual(['20', '10', '180', '90']);
  });

  it('measures the sides as the page is shown', async () => {
    // Shown turned a quarter clockwise, the page's left edge is at the top.
    const { start } = await apply(await page(100, 200, 90), sides('add', 20, 0, 0, 0));
    expect(start).toContain('0.8 0 0 0.8 20 20 cm');
  });

  it('leaves at least a tenth of the page for the content', async () => {
    const { start } = await apply(await page(100, 100), sides('add', 100));
    expect(start).toContain('0.1 0 0 0.1 45 45 cm');
  });
});

describe('trimming the edges', () => {
  it('hides each edge by moving the crop box, and keeps the content', async () => {
    const { result } = await apply(await page(200, 100), sides('trim', 10, 20, 5, 0));
    expect(result.getCropBox()).toEqual({ x: 0, y: 5, width: 180, height: 85 });
    expect(result.getMediaBox()).toEqual({ x: 0, y: 0, width: 200, height: 100 });
  });

  it('is in points: 10 mm is about 28 pt', async () => {
    const { result } = await apply(await page(200, 200), sides('trim', 10 * MM));
    expect(result.getCropBox().width).toBeCloseTo(200 - 20 * MM);
  });
});
