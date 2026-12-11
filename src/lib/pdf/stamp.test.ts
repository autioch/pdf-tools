import { degrees, PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import type { StampSpot } from '@shared';
import { mergePdfs, splitPdf } from './index';
import { makePng } from './test-utils';
import { renderPage, type Rendered } from './testing/pdfjs';

/** Pages of 300 × 200 pt turned by each rotation, the last also cropped off-origin. */
async function awkwardPages(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const rotation of [0, 90, 180, 270, 90]) {
    doc.addPage([300, 200]).setRotation(degrees(rotation));
  }
  doc.getPages()[4]?.setCropBox(50, 40, 200, 120);
  return doc.save();
}

/** A solid black image twice as wide as it is tall. */
const IMAGE = makePng(20, 10, 0x00);

/** The box around the inked pixels, in points from the page's edges as shown (scale 0.5). */
function inkBox({ width, height, data }: Rendered) {
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      if ((data[(row * width + column) * 4] ?? 255) > 128) continue;
      left = Math.min(left, column);
      right = Math.max(right, column + 1);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row + 1);
    }
  }
  return {
    left: left * 2,
    right: (width - right) * 2,
    top: top * 2,
    bottom: (height - bottom) * 2,
  };
}

const hasInk = ({ data }: Rendered) => data.some((value, at) => at % 4 === 0 && value <= 128);

describe.each<StampSpot>(['bottom-right', 'bottom-left', 'bottom-center', 'top-right'])(
  '%s',
  (spot) => {
    it('lands 36 pt from the edges of the page as shown, upright', async () => {
      const { bytes } = await mergePdfs([
        {
          name: 'a.pdf',
          bytes: await awkwardPages(),
          stamp: { image: IMAGE, pages: [0, 1, 2, 3, 4], spot, size: 0.2 },
        },
      ]);
      for (const index of [0, 1, 2, 3, 4]) {
        const box = inkBox(await renderPage(bytes, index));
        const label = `page ${index + 1}`;
        // Twice as wide as tall: upright, not turned on its side.
        const shownWidth = [300, 200, 300, 200, 120][index] ?? 0;
        expect(shownWidth - box.left - box.right, label).toBeCloseTo(0.2 * shownWidth, -1);
        if (spot === 'bottom-left') expect(box.left, label).toBeCloseTo(36, -1);
        else if (spot === 'bottom-center') expect(box.left - box.right, label).toBeCloseTo(0, -1);
        else expect(box.right, label).toBeCloseTo(36, -1);
        if (spot === 'top-right') expect(box.top, label).toBeCloseTo(36, -1);
        else expect(box.bottom, label).toBeCloseTo(36, -1);
      }
    });
  },
);

describe('stamp', () => {
  it('goes only on the pages asked for, following them into the split parts', async () => {
    const { files } = await splitPdf({
      source: {
        name: 'a.pdf',
        bytes: await awkwardPages(),
        stamp: { image: IMAGE, pages: [2], spot: 'bottom-right', size: 0.2 },
      },
      parts: [[0, 1], [2]],
    });
    const inked = async (file: Uint8Array | undefined, index: number) =>
      hasInk(await renderPage(file ?? new Uint8Array(), index));
    expect([await inked(files[0], 0), await inked(files[0], 1), await inked(files[1], 0)]).toEqual([
      false,
      false,
      true,
    ]);
  });

  it('follows the selected pages in a merge, whatever their order', async () => {
    const { bytes } = await mergePdfs([
      {
        name: 'a.pdf',
        bytes: await awkwardPages(),
        pages: [3, 0],
        stamp: { image: IMAGE, pages: [0], spot: 'bottom-left', size: 0.2 },
      },
    ]);
    expect([hasInk(await renderPage(bytes, 0)), hasInk(await renderPage(bytes, 1))]).toEqual([
      false,
      true,
    ]);
  });
});
