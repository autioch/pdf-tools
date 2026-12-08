import { degrees, PDFArray, PDFDocument, PDFRawStream, decodePDFRawStream } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { addTextLayers } from './index';

/** A one-page "OCR" layer `width`×`height` with the word `word` on it. */
async function layer(width: number, height: number, word = 'Invoice'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([width, height]).drawText(word, { x: 10, y: 10, size: 12 });
  return doc.save();
}

async function page(rotation: number, box = { x: 20, y: 30, width: 200, height: 300 }) {
  const doc = await PDFDocument.create();
  const p = doc.addPage([400, 500]);
  p.setCropBox(box.x, box.y, box.width, box.height);
  p.setRotation(degrees(rotation));
  return doc.save();
}

type Matrix = [number, number, number, number, number, number];
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];

/** Where the last drawn form's corners (0,0) and (w,h) of its box land on the page. */
async function placement(bytes: Uint8Array, w: number, h: number) {
  const doc = await PDFDocument.load(bytes);
  const contents = doc.getPage(0).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray() : [];
  const text = streams
    .map((ref) => doc.context.lookup(ref))
    .filter((s): s is PDFRawStream => s instanceof PDFRawStream)
    .map((s) => new TextDecoder().decode(decodePDFRawStream(s).decode()))
    .join('\n');
  // The layer is drawn last, after the original content is wrapped in q…Q.
  const drawn = text.slice(text.lastIndexOf('q\n'));
  let ctm: Matrix = [1, 0, 0, 1, 0, 0];
  for (const match of drawn.matchAll(/((?:-?[\d.e-]+\s+){6})cm/g)) {
    const values = (match[1] ?? '').trim().split(/\s+/).map(Number) as Matrix;
    ctm = multiply(values, ctm);
  }
  const at = (x: number, y: number) =>
    [x * ctm[0] + y * ctm[2] + ctm[4], x * ctm[1] + y * ctm[3] + ctm[5]].map((v) => Math.round(v));
  return { start: at(0, 0), end: at(w, h) };
}

describe('addTextLayers', () => {
  // Crop box x 20…220, y 30…330. Shown, the page is 200×300, or 300×200 when turned sideways.
  it.each([
    [0, [200, 300], [20, 30], [220, 330]],
    [90, [300, 200], [220, 30], [20, 330]],
    [180, [200, 300], [220, 330], [20, 30]],
    [270, [300, 200], [20, 330], [220, 30]],
  ])('lays the layer over a page turned %i°', async (turn, [w = 0, h = 0], start, end) => {
    // The layer comes from a 300 dpi render, so it is larger than the page in points.
    const scale = 300 / 72;
    const out = await addTextLayers({
      source: { name: 'scan.pdf', bytes: await page(turn) },
      layers: [{ page: 0, pdf: await layer(w * scale, h * scale) }],
    });
    expect(await placement(out, w * scale, h * scale)).toEqual({ start, end });
  });

  it('rejects a page that is not in the file', async () => {
    await expect(
      addTextLayers({
        source: { name: 'scan.pdf', bytes: await page(0) },
        layers: [{ page: 3, pdf: await layer(10, 10) }],
      }),
    ).rejects.toMatchObject({ code: 'invalid-pages' });
  });
});
