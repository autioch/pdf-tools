import {
  decodePDFRawStream,
  PDFArray,
  PDFBool,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  type PDFDocument,
  type PDFObject,
} from '@cantoo/pdf-lib';
import { unpredict } from './predictor';

/** Pixels handed to an {@link ImageEncoder}: a JPEG file, or raw 8-bit RGB or gray samples. */
export interface ImageEncodeRequest {
  readonly data: Uint8Array;
  readonly format: 'jpeg' | 'rgb' | 'gray';
  readonly width: number;
  readonly height: number;
  /** Longest side allowed, in pixels; larger images are scaled down to it. */
  readonly maxSide: number;
  /** JPEG quality, 0–1. */
  readonly quality: number;
  /** A JPEG, or the scaled pixels as raw samples in the input's format (`rgb` or `gray`). */
  readonly output: 'jpeg' | 'pixels';
}

export interface EncodedImage {
  /** A baseline RGB JPEG, or raw 8-bit samples. */
  readonly bytes: Uint8Array;
  readonly format: 'jpeg' | 'rgb' | 'gray';
  readonly width: number;
  readonly height: number;
}

/** Re-encodes or scales an image, or returns `null` if it can't. Needs a browser (canvas). */
export type ImageEncoder = (request: ImageEncodeRequest) => Promise<EncodedImage | null>;

export interface ImageCompression {
  /** JPEG quality, 0–1. */
  readonly quality: number;
  /** Most pixels per inch kept, judged against the size of the page the image is on. */
  readonly dpi: number;
  /**
   * Keep images with few colors (diagrams, screenshots, charts) lossless: scaled down, but
   * stored with Flate rather than turned into JPEG, which smears sharp edges.
   */
  readonly keepSharp?: boolean | undefined;
}

/** At most this many distinct colors, an image is a drawing rather than a photo. */
const SHARP_COLORS = 256;

/** True when `data` (raw samples, `step` bytes a pixel) has at most {@link SHARP_COLORS}. */
export function hasFewColors(data: Uint8Array, step: 1 | 3): boolean {
  const seen = new Set<number>();
  for (let at = 0; at < data.length; at += step) {
    const color =
      step === 3
        ? ((data[at] ?? 0) << 16) | ((data[at + 1] ?? 0) << 8) | (data[at + 2] ?? 0)
        : (data[at] ?? 0);
    seen.add(color);
    if (seen.size > SHARP_COLORS) return false;
  }
  return true;
}

/** Images smaller than this aren't worth touching. */
const MIN_BYTES = 50 * 1024;
/** Keep the original unless the new copy is at least 10% smaller. */
const MIN_SAVING = 0.9;

/** Entries replaced or made wrong by re-encoding; everything else (SMask, Intent…) is kept. */
const REWRITTEN = [
  'Filter',
  'DecodeParms',
  'Width',
  'Height',
  'ColorSpace',
  'BitsPerComponent',
  'Length',
  'DL',
];

const lookupName = (dict: PDFDict, key: string): string | undefined => {
  const value = dict.lookup(PDFName.of(key));
  return value instanceof PDFName ? value.decodeText() : undefined;
};
const lookupNumber = (dict: PDFDict, key: string): number | undefined => {
  const value = dict.lookup(PDFName.of(key));
  return value instanceof PDFNumber ? value.asNumber() : undefined;
};

/** The one filter on a stream (`/F` or `[/F]`), `none`, or undefined when there are several. */
function singleFilter(dict: PDFDict): string | undefined {
  const filter = dict.lookup(PDFName.of('Filter'));
  if (filter === undefined) return 'none';
  if (filter instanceof PDFName) return filter.decodeText();
  if (filter instanceof PDFArray && filter.size() === 1) {
    const only = filter.lookup(0);
    return only instanceof PDFName ? only.decodeText() : undefined;
  }
  return undefined;
}

/** 3 for RGB, 1 for gray, undefined for anything we leave alone (CMYK, indexed, Lab…). */
function channels(dict: PDFDict): 1 | 3 | undefined {
  const space = dict.lookup(PDFName.of('ColorSpace'));
  if (space instanceof PDFName) {
    const named = space.decodeText();
    return named === 'DeviceRGB' ? 3 : named === 'DeviceGray' ? 1 : undefined;
  }
  if (space instanceof PDFArray && space.size() === 2) {
    const [kind, profile] = [space.lookup(0), space.lookup(1)];
    if (
      kind instanceof PDFName &&
      kind.decodeText() === 'ICCBased' &&
      profile instanceof PDFRawStream
    ) {
      const n = lookupNumber(profile.dict, 'N');
      return n === 3 ? 3 : n === 1 ? 1 : undefined;
    }
  }
  return undefined;
}

interface Box {
  readonly width: number;
  readonly height: number;
}

const bigger = (a: Box | undefined, b: Box): Box => ({
  width: Math.max(a?.width ?? 0, b.width),
  height: Math.max(a?.height ?? 0, b.height),
});

/** The biggest page each image is drawn on, in points; images in nested forms get the biggest page. */
function pageSizes(doc: PDFDocument): { byImage: Map<string, Box>; largest: Box } {
  const byImage = new Map<string, Box>();
  let largest: Box = { width: 0, height: 0 };
  for (const page of doc.getPages()) {
    const box = { width: page.getWidth(), height: page.getHeight() };
    largest = bigger(largest, box);
    const xObjects = page.node.Resources()?.lookup(PDFName.of('XObject'));
    if (!(xObjects instanceof PDFDict)) continue;
    for (const [, value] of xObjects.entries()) {
      if (!(value instanceof PDFRef)) continue;
      const key = value.toString();
      byImage.set(key, bigger(byImage.get(key), box));
    }
  }
  return { byImage, largest };
}

/**
 * Longest side to scale an image down to, so neither of its sides falls under `dpi` pixels per
 * inch of the page's matching side. Taking the side that needs more keeps a long strip (say
 * 40000 × 512 px across a page) from losing its short side, which scaling by the longest side
 * alone would squash to a few pixels. Assumes the image is drawn upright, as nearly all are.
 */
export function targetSide(image: Box, page: Box, dpi: number): number {
  const scale = Math.min(
    1,
    Math.max(((page.width / 72) * dpi) / image.width, ((page.height / 72) * dpi) / image.height),
  );
  return Math.max(1, Math.round(Math.max(image.width, image.height) * scale));
}

/** What to send to the encoder for this stream, or undefined to leave it as it is. */
function encodeInput(
  stream: PDFRawStream,
): Pick<ImageEncodeRequest, 'data' | 'format'> | undefined {
  const { dict } = stream;
  if (lookupName(dict, 'Subtype') !== 'Image' || stream.contents.length < MIN_BYTES)
    return undefined;
  if (dict.lookup(PDFName.of('ImageMask')) === PDFBool.True || dict.has(PDFName.of('Decode'))) {
    return undefined;
  }
  if (lookupNumber(dict, 'BitsPerComponent') !== 8) return undefined;
  const colors = channels(dict);
  if (!colors) return undefined;
  const filter = singleFilter(dict);
  if (filter === 'DCTDecode') return { data: stream.contents, format: 'jpeg' };
  // Raw samples: only Flate, and nothing see-through (JPEG has no alpha, and the mask would
  // have to be scaled to match).
  if (filter !== 'FlateDecode' || dict.has(PDFName.of('SMask'))) return undefined;
  const width = lookupNumber(dict, 'Width') ?? 0;
  const height = lookupNumber(dict, 'Height') ?? 0;
  let data: Uint8Array | undefined = decodePDFRawStream(stream).decode();
  let params = dict.lookup(PDFName.of('DecodeParms'));
  if (params instanceof PDFArray && params.size() === 1) params = params.lookup(0);
  if (params instanceof PDFDict) {
    const predictor = {
      predictor: lookupNumber(params, 'Predictor') ?? 1,
      colors: lookupNumber(params, 'Colors') ?? 1,
      bitsPerComponent: lookupNumber(params, 'BitsPerComponent') ?? 8,
      columns: lookupNumber(params, 'Columns') ?? 1,
    };
    if (predictor.predictor !== 1 && (predictor.colors !== colors || predictor.columns !== width))
      return undefined;
    data = unpredict(data, predictor, height);
  } else if (params !== undefined) {
    return undefined;
  }
  if (data?.length !== width * height * colors) return undefined;
  return { data, format: colors === 3 ? 'rgb' : 'gray' };
}

/**
 * Re-encode large RGB and gray images as JPEG at `quality`, scaled down to about `dpi` pixels
 * per inch of the page they're on (see {@link targetSide}). With `keepSharp`, raw images with
 * few colors are scaled the same way but stay lossless. Keeps an image unless the new copy is
 * at least 10% smaller. Returns how many images were replaced.
 */
export async function compressImages(
  doc: PDFDocument,
  { quality, dpi, keepSharp }: ImageCompression,
  encode: ImageEncoder,
): Promise<number> {
  const { byImage, largest } = pageSizes(doc);
  let replaced = 0;
  for (const [ref, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    let input;
    try {
      input = encodeInput(object);
    } catch {
      continue; // A stream that doesn't decode is left as it is.
    }
    if (!input) continue;
    const width = lookupNumber(object.dict, 'Width') ?? 0;
    const height = lookupNumber(object.dict, 'Height') ?? 0;
    const page = byImage.get(ref.toString()) ?? largest;
    const maxSide = targetSide({ width, height }, page, dpi);
    const sharp =
      keepSharp === true &&
      input.format !== 'jpeg' &&
      hasFewColors(input.data, input.format === 'rgb' ? 3 : 1);
    const request = { ...input, width, height, maxSide, quality };
    const result = !sharp
      ? await encode({ ...request, output: 'jpeg' })
      : maxSide >= Math.max(width, height)
        ? { bytes: input.data, width, height, format: input.format }
        : await encode({ ...request, output: 'pixels' });
    if (!result) continue;

    const entries: Record<string, PDFObject> = {};
    for (const [key, value] of object.dict.entries()) {
      if (!REWRITTEN.includes(key.decodeText())) entries[key.decodeText()] = value;
    }
    const kept = {
      ...entries,
      Width: result.width,
      Height: result.height,
      ColorSpace: result.format === 'gray' ? 'DeviceGray' : 'DeviceRGB',
      BitsPerComponent: 8,
    };
    const stream =
      result.format === 'jpeg'
        ? doc.context.stream(result.bytes, { ...kept, Filter: 'DCTDecode' })
        : doc.context.flateStream(result.bytes, kept);
    if (stream.getContentsSize() > object.contents.length * MIN_SAVING) continue;
    doc.context.assign(ref, stream);
    replaced++;
  }
  return replaced;
}
