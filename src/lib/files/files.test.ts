import { describe, expect, it } from 'vitest';
import {
  detectKind,
  fileKind,
  hasPdfSignature,
  isPdfFile,
  jpegOrientation,
  toFilename,
} from './index';

const encode = (s: string) => new TextEncoder().encode(s);

describe('hasPdfSignature', () => {
  it('detects a header at the start', () => {
    expect(hasPdfSignature(encode('%PDF-1.7\n...'))).toBe(true);
  });
  it('detects a header after leading junk', () => {
    expect(hasPdfSignature(encode(`${' '.repeat(500)}%PDF-1.4`))).toBe(true);
  });
  it('rejects other content', () => {
    expect(hasPdfSignature(encode('PK\u0003\u0004 zip'))).toBe(false);
    expect(hasPdfSignature(new Uint8Array())).toBe(false);
  });
  it('ignores a header beyond the search window', () => {
    expect(hasPdfSignature(encode(`${' '.repeat(2000)}%PDF-1.4`))).toBe(false);
  });
});

describe('isPdfFile', () => {
  it('checks content rather than name', async () => {
    expect(await isPdfFile(new File([encode('%PDF-1.7')], 'x.txt'))).toBe(true);
    expect(await isPdfFile(new File([encode('hello')], 'x.pdf'))).toBe(false);
  });
});

describe('toFilename', () => {
  it.each([
    ['report', 'report.pdf'],
    ['  report.PDF ', 'report.pdf'],
    ['a/b:c*?', 'abc.pdf'],
    ['', 'merged.pdf'],
    ['...', 'merged.pdf'],
    ['.pdf', 'merged.pdf'],
  ])('%j → %s', (input, expected) => {
    expect(toFilename(input, 'pdf', 'merged')).toBe(expected);
  });
});

describe('detectKind', () => {
  const bytes = (...values: (number | string)[]) =>
    new Uint8Array(
      values.flatMap((value) => (typeof value === 'string' ? [...encode(value)] : [value])),
    );
  it.each([
    ['pdf', encode('%PDF-1.7')],
    ['jpeg', bytes(0xff, 0xd8, 0xff, 0xe0)],
    ['png', bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a)],
    ['webp', bytes('RIFF', 0, 0, 0, 0, 'WEBPVP8 ')],
    ['heic', bytes(0, 0, 0, 24, 'ftypheic')],
    ['heic', bytes(0, 0, 0, 24, 'ftypmif1')],
    ['unknown', bytes(0, 0, 0, 24, 'ftypisom')],
    ['avif', bytes(0, 0, 0, 24, 'ftypavif', 0, 0, 0, 0, 'mif1miaf')],
    ['avif', bytes(0, 0, 0, 24, 'ftypmif1', 0, 0, 0, 0, 'avifmiaf')],
    ['heic', bytes(0, 0, 0, 24, 'ftypmif1', 0, 0, 0, 0, 'heicmiaf')],
    // A compatible brand past the end of the box belongs to the next box.
    ['heic', bytes(0, 0, 0, 16, 'ftypmif1', 0, 0, 0, 0, 'avif')],
    ['gif', encode('GIF89a')],
    ['gif', encode('GIF87a')],
    ['tiff', bytes('II*', 0, 8, 0, 0, 0)],
    ['tiff', bytes('MM', 0, '*', 0, 0, 0, 8)],
    ['bmp', bytes('BM', 0, 0, 0, 0, 0, 0, 0, 0, 54, 0, 0, 0, 40, 0, 0, 0)],
    ['bmp', bytes('BM', 0, 0, 0, 0, 0, 0, 0, 0, 26, 0, 0, 0, 12, 0, 0, 0)],
    ['unknown', encode('BMW owners manual, page 1')],
    ['unknown', new Uint8Array()],
  ] as const)('%s', (kind, input) => {
    expect(detectKind(input)).toBe(kind);
  });

  it('reads the kind from a file’s content', async () => {
    expect(await fileKind(new File([new Uint8Array([0xff, 0xd8, 0xff, 0xdb])], 'scan.pdf'))).toBe(
      'jpeg',
    );
  });
});

/** A JPEG header with an EXIF block holding just the orientation tag. */
function jpegWithOrientation(orientation: number, little: boolean): Uint8Array {
  const tiff = new DataView(new ArrayBuffer(26));
  tiff.setUint16(0, little ? 0x4949 : 0x4d4d);
  tiff.setUint16(2, 42, little);
  tiff.setUint32(4, 8, little);
  tiff.setUint16(8, 1, little); // one entry
  tiff.setUint16(10, 0x0112, little);
  tiff.setUint16(12, 3, little); // SHORT
  tiff.setUint32(14, 1, little);
  tiff.setUint16(18, orientation, little);
  const exif = [...encode('Exif'), 0, 0, ...new Uint8Array(tiff.buffer)];
  const length = exif.length + 2;
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0,
    4,
    0,
    0, // a JFIF-like segment to skip
    0xff,
    0xe1,
    length >> 8,
    length & 0xff,
    ...exif,
    0xff,
    0xda,
    0,
    2,
  ]);
}

describe('jpegOrientation', () => {
  it('reads the EXIF orientation in either byte order', () => {
    expect(jpegOrientation(jpegWithOrientation(6, true))).toBe(6);
    expect(jpegOrientation(jpegWithOrientation(8, false))).toBe(8);
  });
  it('is 1 without EXIF, or with a value out of range', () => {
    expect(jpegOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]))).toBe(1);
    expect(jpegOrientation(jpegWithOrientation(9, true))).toBe(1);
    expect(jpegOrientation(new Uint8Array([0xff, 0xd8]))).toBe(1);
  });
});
