import { concatTransformationMatrix, degrees, PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, splitPdf, type PageNumberPosition } from './index';
import { placedText } from './testing/pdfjs';

/** Pages of 300 × 200 pt turned by each rotation, the last also cropped. */
async function awkwardPages(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const rotation of [0, 90, 180, 270, 90]) {
    const page = doc.addPage([300, 200]);
    page.setRotation(degrees(rotation));
    // A scaled coordinate system left behind by the page's own content.
    page.pushOperators(concatTransformationMatrix(2, 0, 0, 2, 30, 30));
  }
  doc.getPages()[4]?.setCropBox(50, 40, 200, 120);
  return doc.save();
}

const CAP_HEIGHT = 7.18; // Helvetica at 10 pt

describe.each<PageNumberPosition>(['bottom-center', 'bottom-right', 'top-right'])('%s', (at) => {
  it('puts each number upright, 24 pt from the edges of the page as shown', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await awkwardPages() }], {
      pageNumbers: at,
    });
    for (const index of [0, 1, 2, 3, 4]) {
      const { width, height, items } = await placedText(bytes, index);
      expect(items).toHaveLength(1);
      const [number] = items;
      expect(number?.text).toBe(String(index + 1));
      expect(number?.upright, `page ${index + 1} upright`).toBe(true);
      const { left = 0, right = 0, bottom = 0 } = number ?? {};
      if (at === 'bottom-center') expect(Math.abs(left - right)).toBeLessThan(0.5);
      else expect(right).toBeCloseTo(24, 0);
      if (at === 'top-right') expect(height - bottom - CAP_HEIGHT).toBeCloseTo(24, 0);
      else expect(bottom).toBeCloseTo(24, 0);
      expect(left + right).toBeLessThan(width);
    }
  });
});

describe('page numbers', () => {
  it('count the result’s pages across merged files', async () => {
    const one = await PDFDocument.create();
    one.addPage([100, 100]);
    const { bytes } = await mergePdfs(
      [
        { name: 'a.pdf', bytes: await one.save() },
        { name: 'b.pdf', bytes: await one.save() },
      ],
      { pageNumbers: 'bottom-center' },
    );
    const texts = await Promise.all([0, 1].map(async (i) => (await placedText(bytes, i)).items));
    expect(texts.map((items) => items.map((item) => item.text))).toEqual([['1'], ['2']]);
  });

  it('start again at 1 in each split part', async () => {
    const { files } = await splitPdf({
      source: { name: 'a.pdf', bytes: await awkwardPages() },
      parts: [[0, 1], [2]],
      pageNumbers: 'bottom-right',
    });
    const first = await Promise.all(files.map(async (file) => (await placedText(file, 0)).items));
    expect(first.map((items) => items.map((item) => item.text))).toEqual([['1'], ['1']]);
  });

  it('are left out unless asked for', async () => {
    const { bytes } = await mergePdfs([{ name: 'a.pdf', bytes: await awkwardPages() }]);
    expect((await placedText(bytes, 0)).items).toEqual([]);
  });
});
