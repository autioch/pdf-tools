import { PDFDocument, PDFName, PDFNumber, PDFRawStream } from '@cantoo/pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import { mergePdfs, splitPdf, type ImageEncoder } from './index';
import { targetSide } from './compress-images';
import { makeJpegHeader, makePng } from './test-utils';

/** A one-page PDF showing `image` across the page. */
async function pdfWithImage(image: { png?: Uint8Array; jpeg?: Uint8Array }, page = 600) {
  const doc = await PDFDocument.create();
  const embedded = image.png
    ? await doc.embedPng(image.png)
    : await doc.embedJpg(image.jpeg ?? new Uint8Array());
  doc.addPage([page, page]).drawImage(embedded, { x: 0, y: 0, width: page, height: page });
  return doc.save();
}

/** A JPEG pdf-lib accepts, padded past the 50 KB threshold (pdf-lib never decodes it). */
const bigJpeg = (width: number, height: number) => {
  const header = makeJpegHeader(width, height);
  const padded = new Uint8Array(80_000);
  padded.set(header.subarray(0, -2));
  padded.set([0xff, 0xd9], padded.length - 2);
  return padded;
};

async function images(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  return doc.context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .filter(
      (object): object is PDFRawStream =>
        object instanceof PDFRawStream &&
        object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'),
    );
}

const fakeEncoder = (size = 1_000): ImageEncoder =>
  vi.fn(async ({ width, height, maxSide }) => {
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
    const bytes = new Uint8Array(size);
    bytes.set(makeJpegHeader(w, h));
    return { bytes, width: w, height: h };
  });

describe('repeated streams', () => {
  it('keeps one copy of an image repeated across merged files', async () => {
    const file = await pdfWithImage({ png: makePng(600, 600, 0x40) });
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: file },
      { name: 'b.pdf', bytes: file },
    ]);
    expect(await images(bytes)).toHaveLength(1);
    // Two copies would double it; the rest is page objects and the XMP packet (~600 bytes).
    expect(bytes.length).toBeLessThan(file.length * 1.6);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
  });

  it('keeps images that differ', async () => {
    const { bytes } = await mergePdfs([
      { name: 'a.pdf', bytes: await pdfWithImage({ png: makePng(50, 50, 0x40) }) },
      { name: 'b.pdf', bytes: await pdfWithImage({ png: makePng(50, 50, 0x41) }) },
    ]);
    expect(await images(bytes)).toHaveLength(2);
  });
});

describe('image compression', () => {
  const compress = { quality: 0.7, dpi: 150 };

  it('re-encodes a big JPEG, scaled to the dpi limit for its page', async () => {
    const encodeImage = fakeEncoder();
    const { bytes } = await mergePdfs(
      [{ name: 'a.pdf', bytes: await pdfWithImage({ jpeg: bigJpeg(4000, 4000) }, 720) }],
      { compress },
      undefined,
      { encodeImage },
    );
    // A 720 pt page is 10 inches: 1500 px at 150 dpi.
    expect(encodeImage).toHaveBeenCalledWith(
      expect.objectContaining({ format: 'jpeg', width: 4000, maxSide: 1500, quality: 0.7 }),
    );
    const [image] = await images(bytes);
    expect(image?.dict.get(PDFName.of('Width'))).toEqual(PDFNumber.of(1500));
    expect(image?.dict.get(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'));
    expect(image?.contents.length).toBe(1_000);
  });

  it.each([
    // A4 portrait scan at 300 dpi: halved, as before.
    [{ width: 2480, height: 3508 }, { width: 595, height: 842 }, 1754],
    // A photo on a landscape page.
    [{ width: 4000, height: 3000 }, { width: 842, height: 595 }, 1754],
    // A strip across a short page keeps 150 dpi on its short side too.
    [{ width: 40_000, height: 512 }, { width: 500, height: 125 }, 20_345],
    // Already under the limit: left at its size.
    [{ width: 200, height: 200 }, { width: 300, height: 300 }, 200],
  ])('scales a %o image on a %o page to %i px', (image, page, side) => {
    expect(targetSide(image, page, 150)).toBe(side);
  });

  it('sends raw RGB samples from a Flate image', async () => {
    const doc = await PDFDocument.create();
    // Noise, so Flate can't shrink it under the 50 KB threshold.
    const pixels = new Uint8Array(200 * 200 * 3);
    for (let at = 0; at < pixels.length; at += 65_536) {
      crypto.getRandomValues(pixels.subarray(at, at + 65_536));
    }
    const image = doc.context.register(
      doc.context.flateStream(pixels, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 200,
        Height: 200,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
      }),
    );
    doc.addPage([300, 300]).node.setXObject(PDFName.of('Im0'), image);
    const encodeImage = fakeEncoder();
    await mergePdfs([{ name: 'a.pdf', bytes: await doc.save() }], { compress }, undefined, {
      encodeImage,
    });
    expect(encodeImage).toHaveBeenCalledWith(
      expect.objectContaining({ format: 'rgb', width: 200, height: 200, maxSide: 200 }),
    );
    const call = vi.mocked(encodeImage).mock.calls[0]?.[0];
    expect(call?.data).toEqual(pixels);
  });

  it('leaves small images alone', async () => {
    const encodeImage = fakeEncoder();
    await mergePdfs(
      [{ name: 'a.pdf', bytes: await pdfWithImage({ png: makePng(300, 300, 0x40) }) }],
      { compress },
      undefined,
      { encodeImage },
    );
    // A flat gray PNG compresses to almost nothing: under the 50 KB threshold, left alone.
    expect(encodeImage).not.toHaveBeenCalled();
  });

  it('keeps the original when the new copy isn’t 10% smaller', async () => {
    const encodeImage = fakeEncoder(75_000);
    const { bytes } = await mergePdfs(
      [{ name: 'a.pdf', bytes: await pdfWithImage({ jpeg: bigJpeg(800, 800) }) }],
      { compress },
      undefined,
      { encodeImage },
    );
    expect(encodeImage).toHaveBeenCalledOnce();
    expect((await images(bytes))[0]?.contents.length).toBe(80_000);
  });

  it('leaves images alone without the option, and works on split parts', async () => {
    const encodeImage = fakeEncoder();
    const source = { name: 'a.pdf', bytes: await pdfWithImage({ jpeg: bigJpeg(3000, 3000) }) };
    await mergePdfs([source], {}, undefined, { encodeImage });
    expect(encodeImage).not.toHaveBeenCalled();
    const { files } = await splitPdf({ source, parts: [[0]], compress }, { encodeImage });
    expect(encodeImage).toHaveBeenCalledOnce();
    expect((await images(files[0] ?? new Uint8Array()))[0]?.contents.length).toBe(1_000);
  });
});
