import { decodePDFRawStream, PDFDocument, PDFName, PDFNumber, PDFRawStream } from '@cantoo/pdf-lib';
import { deflateSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { mergePdfs, splitPdf, type ImageEncoder } from './index';
import { nodeEncoder } from './testing/encoder';
import { hasFewColors, targetSide } from './compress-images';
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
    return { bytes, width: w, height: h, format: 'jpeg' as const };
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

/** RGB samples picking at random from `colors` shades, so Flate can't squeeze them small. */
function speckled(width: number, height: number, colors: number): Uint8Array {
  const pixels = new Uint8Array(width * height * 3);
  const picks = new Uint8Array(width * height);
  for (let at = 0; at < picks.length; at += 65_536) {
    crypto.getRandomValues(picks.subarray(at, at + 65_536));
  }
  for (let pixel = 0; pixel < picks.length; pixel++) {
    const shade = (picks[pixel] ?? 0) % colors;
    pixels.set([shade, 255 - shade, (shade * 7) & 0xff], pixel * 3);
  }
  return pixels;
}

/** A one-page PDF drawing a raw RGB image stored with `contents` and `extra` entries. */
async function pdfWithRawImage(
  width: number,
  height: number,
  contents: Uint8Array,
  extra: Record<string, unknown> = {},
  page = 300,
) {
  const doc = await PDFDocument.create();
  const image = doc.context.register(
    doc.context.stream(contents, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: width,
      Height: height,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      Filter: 'FlateDecode',
      ...extra,
    }),
  );
  doc.addPage([page, page]).node.setXObject(PDFName.of('Im0'), image);
  return doc.save();
}

describe('keeping diagrams sharp', () => {
  const sharp = { quality: 0.7, dpi: 150, keepSharp: true };
  const shrink = (bytes: Uint8Array, compress: typeof sharp) =>
    mergePdfs([{ name: 'a.pdf', bytes }], { compress }, undefined, { encodeImage: nodeEncoder });

  it('counts colors up to the limit', () => {
    expect(hasFewColors(speckled(64, 64, 200), 3)).toBe(true);
    expect(hasFewColors(speckled(64, 64, 256), 3)).toBe(true);
    expect(hasFewColors(crypto.getRandomValues(new Uint8Array(64 * 64 * 3)), 3)).toBe(false);
    expect(
      hasFewColors(
        Uint8Array.from({ length: 256 }, (_, i) => i),
        1,
      ),
    ).toBe(true);
  });

  it('scales an image with few colors but stores it with Flate, not JPEG', async () => {
    const pixels = speckled(1200, 1200, 200);
    const bytes = await pdfWithRawImage(1200, 1200, deflateSync(pixels));
    const [image] = await images((await shrink(bytes, sharp)).bytes);
    expect(image?.dict.lookup(PDFName.of('Filter'))).toBe(PDFName.of('FlateDecode'));
    expect(image?.dict.lookup(PDFName.of('Width'))).toEqual(PDFNumber.of(625));

    const [jpeg] = await images((await shrink(bytes, { ...sharp, keepSharp: false })).bytes);
    expect(jpeg?.dict.lookup(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'));
  });

  it('still turns a photo into JPEG', async () => {
    const pixels = new Uint8Array(1200 * 1200 * 3);
    for (let at = 0; at < pixels.length; at += 65_536) {
      crypto.getRandomValues(pixels.subarray(at, at + 65_536));
    }
    const bytes = await pdfWithRawImage(1200, 1200, deflateSync(pixels));
    const [image] = await images((await shrink(bytes, sharp)).bytes);
    expect(image?.dict.lookup(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'));
  });

  it('keeps every pixel of an image that needs no scaling', async () => {
    // Stored without compression, so Flate alone makes it over 10% smaller.
    const pixels = speckled(400, 400, 4);
    const bytes = await pdfWithRawImage(400, 400, deflateSync(pixels, { level: 0 }));
    const [image] = await images((await shrink(bytes, sharp)).bytes);
    expect(image?.dict.lookup(PDFName.of('Width'))).toEqual(PDFNumber.of(400));
    expect(image && decodePDFRawStream(image).decode()).toEqual(pixels);
  });

  it('reads images stored with PNG row filters', async () => {
    const pixels = speckled(300, 300, 256);
    const rows = new Uint8Array(301 * 300 * 3 + 300).fill(0);
    for (let row = 0; row < 300; row++) {
      // Filter type 1 (Sub): each sample minus the one to its left.
      const at = row * (300 * 3 + 1);
      rows[at] = 1;
      for (let x = 0; x < 900; x++) {
        const left = x >= 3 ? (pixels[row * 900 + x - 3] ?? 0) : 0;
        rows[at + 1 + x] = ((pixels[row * 900 + x] ?? 0) - left) & 0xff;
      }
    }
    const bytes = await pdfWithRawImage(300, 300, deflateSync(rows), {
      DecodeParms: { Predictor: 11, Colors: 3, BitsPerComponent: 8, Columns: 300 },
    });
    const encodeImage = fakeEncoder();
    await mergePdfs(
      [{ name: 'a.pdf', bytes }],
      { compress: { quality: 0.7, dpi: 150 } },
      undefined,
      {
        encodeImage,
      },
    );
    expect(vi.mocked(encodeImage).mock.calls[0]?.[0].data).toEqual(pixels);
  });
});
