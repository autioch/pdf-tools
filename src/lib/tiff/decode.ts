import UTIF from 'utif';
import type { Ifd } from 'utif';

/** One page of a TIFF file as RGBA pixels. */
export interface TiffPage {
  readonly width: number;
  readonly height: number;
  /** Four bytes per pixel, rows top to bottom. */
  readonly rgba: Uint8Array<ArrayBuffer>;
  /** Pixels per inch, when the file says. */
  readonly dpi: number | undefined;
  /** Black and white only (fax and most document scans): PNG keeps these sharp and small. */
  readonly bilevel: boolean;
}

/** NewSubfileType bit for a smaller copy of another page (a preview), not a page of its own. */
const REDUCED_IMAGE = 1;
const JPEG = 7;
const RGB = 2;
const INCH = 2;
const CENTIMETER = 3;

const firstNumber = (ifd: Ifd, tag: `t${number}`): number | undefined => {
  const value = ifd[tag]?.[0];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

function readDpi(ifd: Ifd): number | undefined {
  const resolution = firstNumber(ifd, 't282');
  if (!resolution || resolution <= 0) return undefined;
  // ResolutionUnit defaults to inches; "no unit" (1) tells only the aspect ratio.
  const unit = firstNumber(ifd, 't296') ?? INCH;
  if (unit === INCH) return resolution;
  if (unit === CENTIMETER) return resolution * 2.54;
  return undefined;
}

/**
 * Decode one page. JPEG data in a TIFF can hold RGB or YCbCr, and the TIFF says which; the
 * bundled JPEG decoder guesses YCbCr unless told otherwise, which turns RGB pages (ImageMagick
 * and Pillow write these) into the wrong colors. So for those it is told not to convert.
 */
function decodePage(buffer: ArrayBuffer, ifd: Ifd, ifds: Ifd[]): void {
  if (firstNumber(ifd, 't259') !== JPEG || firstNumber(ifd, 't262') !== RGB) {
    UTIF.decodeImage(buffer, ifd, ifds);
    return;
  }
  const Decoder = UTIF.JpegDecoder;
  UTIF.JpegDecoder = class extends Decoder {
    constructor() {
      super();
      this.B = 0;
    }
  };
  try {
    UTIF.decodeImage(buffer, ifd, ifds);
  } finally {
    UTIF.JpegDecoder = Decoder;
  }
}

/** More pages than any real scan; a guard against files that claim millions. */
const MAX_PAGES = 2000;

/**
 * Walk the chain of page directories before utif does: it follows the chain without checking,
 * so a damaged file pointing back at an earlier page would keep it busy forever.
 */
function checkPageChain(bytes: Uint8Array): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 8) throw new Error('Not a TIFF file.');
  const little = view.getUint16(0) === 0x4949;
  const seen = new Set<number>();
  let at = view.getUint32(4, little);
  while (at !== 0) {
    if (seen.has(at) || seen.size >= MAX_PAGES || at + 2 > bytes.length) {
      throw new Error('This TIFF file is damaged.');
    }
    seen.add(at);
    const next = at + 2 + view.getUint16(at, little) * 12;
    if (next + 4 > bytes.length) throw new Error('This TIFF file is damaged.');
    at = view.getUint32(next, little);
  }
}

/**
 * The pages of a TIFF file, decoded one at a time as they are asked for, so a long scan never
 * holds more than one page of pixels. Previews stored next to the pages are skipped.
 * Throws when the file can't be read or holds no page.
 */
export function* decodeTiff(bytes: Uint8Array): Generator<TiffPage, void, undefined> {
  checkPageChain(bytes);
  const buffer = bytes.slice().buffer;
  const ifds = UTIF.decode(buffer);
  let pages = 0;
  for (const ifd of ifds) {
    if (((firstNumber(ifd, 't254') ?? 0) & REDUCED_IMAGE) !== 0) continue;
    if (firstNumber(ifd, 't256') === undefined) continue;
    decodePage(buffer, ifd, ifds);
    const { width, height } = ifd;
    if (!width || !height) continue;
    const rgba = UTIF.toRGBA8(ifd);
    // The packed samples aren't needed once the RGBA copy exists.
    delete ifd.data;
    pages++;
    yield {
      width,
      height,
      rgba,
      dpi: readDpi(ifd),
      bilevel: (firstNumber(ifd, 't258') ?? 1) === 1 && (ifd.t258?.length ?? 1) === 1,
    };
  }
  if (pages === 0) throw new Error('No pages in this TIFF file.');
}
