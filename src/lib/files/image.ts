import type { FileKind } from './detect';

/** An image in a format PDF can hold as it is. */
export interface EmbeddableImage {
  readonly bytes: Uint8Array;
  readonly kind: 'jpeg' | 'png';
}

/** The browser couldn't decode an image (HEIC outside Safari, a broken file…). */
export class ImageDecodeError extends Error {
  constructor(readonly kind: FileKind) {
    super(`Couldn’t decode a ${kind} image.`);
    this.name = 'ImageDecodeError';
  }
}

/**
 * The EXIF orientation (1–8) of a JPEG, or 1 when it has none. Cameras store photos sideways
 * and set this tag instead of turning the pixels; PDF ignores it.
 */
export function jpegOrientation(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1] ?? 0;
    const length = view.getUint16(at + 2);
    // Start of scan: image data follows, no more metadata.
    if (marker === 0xda || length < 2) break;
    if (marker === 0xe1) {
      const orientation = readOrientation(view, at + 4, length - 2);
      if (orientation !== undefined) return orientation;
    }
    at += 2 + length;
  }
  return 1;
}

function readOrientation(view: DataView, start: number, length: number): number | undefined {
  const end = start + length;
  // "Exif\0\0", then a TIFF header.
  if (end > view.byteLength || length < 14 || view.getUint32(start) !== 0x45786966) {
    return undefined;
  }
  const tiff = start + 6;
  const little = view.getUint16(tiff) === 0x4949;
  const ifd = tiff + view.getUint32(tiff + 4, little);
  if (ifd + 2 > end) return undefined;
  const count = view.getUint16(ifd, little);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) return undefined;
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return undefined;
}

/**
 * Get an image ready to go into a PDF. JPEG and PNG pass through untouched, unless a JPEG is
 * stored sideways; other formats (WebP, HEIC, AVIF, GIF, BMP) are decoded by the browser and
 * saved as JPEG. A GIF gives its first frame.
 * Throws {@link ImageDecodeError} when the browser can't decode the image.
 */
export async function prepareImage(file: Blob, kind: FileKind): Promise<EmbeddableImage> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (kind === 'png') return { bytes, kind };
  if (kind === 'jpeg' && jpegOrientation(bytes) === 1) return { bytes, kind };
  try {
    // createImageBitmap applies the EXIF orientation, so the pixels come out upright.
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No 2D canvas.');
    // JPEG has no transparency: put see-through parts on white, like paper.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: 'jpeg' };
  } catch {
    throw new ImageDecodeError(kind);
  }
}
