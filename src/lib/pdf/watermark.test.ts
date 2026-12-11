import { degrees, PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { mergePdfs, splitPdf, type WatermarkPosition } from './index';
import { makePng } from './test-utils';
import { renderPage, type Rendered } from './testing/pdfjs';
import { placeWatermark } from './watermark';

/** A solid black bar four times as wide as it is tall, standing in for drawn text. */
const drawText = async () => makePng(40, 10, 0x00);

/** Pages of 300 × 200 pt turned by each rotation, the last also cropped off-origin. */
async function awkwardPages(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const rotation of [0, 90, 180, 270, 90]) {
    doc.addPage([300, 200]).setRotation(degrees(rotation));
  }
  doc.getPages()[4]?.setCropBox(50, 40, 200, 120);
  return doc.save();
}

/** Middle of the inked pixels, and how much ink lies in each quarter of the page. */
function ink({ width, height, data }: Rendered) {
  let count = 0;
  let x = 0;
  let y = 0;
  const quarters = [0, 0, 0, 0]; // top left, top right, bottom left, bottom right
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      if ((data[(row * width + column) * 4] ?? 255) > 240) continue;
      count++;
      x += column;
      y += row;
      const quarter = (row < height / 2 ? 0 : 2) + (column < width / 2 ? 0 : 1);
      quarters[quarter] = (quarters[quarter] ?? 0) + 1;
    }
  }
  return { x: x / count / width, y: y / count / height, quarters };
}

describe('placeWatermark', () => {
  it('centers the turned image on the page and keeps it inside', () => {
    const shown = { width: 595, height: 842 };
    const { u, v, width, height, angle } = placeWatermark(shown, 4, 'diagonal');
    const middle = {
      u: u + (width / 2) * Math.cos(angle) - (height / 2) * Math.sin(angle),
      v: v + (width / 2) * Math.sin(angle) + (height / 2) * Math.cos(angle),
    };
    expect(middle.u).toBeCloseTo(shown.width / 2);
    expect(middle.v).toBeCloseTo(shown.height / 2);
    expect(width).toBeLessThanOrEqual(0.7 * Math.hypot(shown.width, shown.height));
  });

  it('keeps short text from growing past a fifth of the shorter side', () => {
    expect(placeWatermark({ width: 595, height: 842 }, 2, 'diagonal').height).toBeCloseTo(119);
  });

  it('puts the bottom text level, centered, above the page numbers', () => {
    const place = placeWatermark({ width: 300, height: 200 }, 4, 'bottom');
    expect(place).toMatchObject({ angle: 0, v: 40, height: 16, width: 64 });
    expect(place.u).toBeCloseTo((300 - 64) / 2);
  });
});

describe.each<WatermarkPosition>(['diagonal', 'bottom'])('%s watermark', (position) => {
  it('lands in the same spot on the page as shown, whatever its turn and crop', async () => {
    const { bytes } = await mergePdfs(
      [{ name: 'a.pdf', bytes: await awkwardPages() }],
      { watermark: { text: 'Draft', position, strength: 'strong' } },
      undefined,
      { drawText },
    );
    for (const index of [0, 1, 2, 3, 4]) {
      const found = ink(await renderPage(bytes, index));
      expect(found.x, `page ${index + 1}`).toBeCloseTo(0.5, 1);
      if (position === 'diagonal') {
        expect(found.y, `page ${index + 1}`).toBeCloseTo(0.5, 1);
        // Rising from bottom left to top right, never the other way.
        const [topLeft = 0, topRight = 0, bottomLeft = 0, bottomRight = 0] = found.quarters;
        expect(topRight + bottomLeft, `page ${index + 1}`).toBeGreaterThan(
          4 * (topLeft + bottomRight),
        );
      } else {
        expect(found.y, `page ${index + 1}`).toBeGreaterThan(0.6);
      }
    }
  });
});

describe('watermark', () => {
  it('stores the image once and draws it on every part of a split', async () => {
    const result = await splitPdf(
      {
        source: { name: 'a.pdf', bytes: await awkwardPages() },
        parts: [[0, 1], [2]],
        watermark: { text: 'Draft', position: 'diagonal', strength: 'light' },
      },
      { drawText },
    );
    for (const file of result.files) {
      const doc = await PDFDocument.load(file);
      const images = doc.context
        .enumerateIndirectObjects()
        .filter(([, object]) => String(object).includes('/Subtype /Image'));
      // The picture and its transparency mask.
      expect(images.length).toBeLessThanOrEqual(2);
    }
    const light = ink(await renderPage(result.files[1] ?? new Uint8Array(), 0));
    expect(light.x).toBeCloseTo(0.5, 1);
  });

  it('is left out without a way to draw the text', async () => {
    const source = { name: 'a.pdf', bytes: await awkwardPages() };
    const { bytes } = await mergePdfs([source], {
      watermark: { text: 'Draft', position: 'diagonal', strength: 'strong' },
    });
    expect(ink(await renderPage(bytes, 0)).quarters).toEqual([0, 0, 0, 0]);
  });
});
