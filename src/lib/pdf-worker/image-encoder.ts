/// <reference lib="webworker" />
import type { ImageEncodeRequest, ImageEncoder } from '@lib/pdf';

/** Raw RGB or gray samples as RGBA pixels for a canvas. */
function toImageData({ data, format, width, height }: ImageEncodeRequest): ImageData {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const step = format === 'rgb' ? 3 : 1;
  for (let pixel = 0, from = 0; pixel < width * height; pixel++, from += step) {
    const at = pixel * 4;
    rgba[at] = data[from] ?? 0;
    rgba[at + 1] = data[from + (step === 3 ? 1 : 0)] ?? 0;
    rgba[at + 2] = data[from + (step === 3 ? 2 : 0)] ?? 0;
    rgba[at + 3] = 255;
  }
  return new ImageData(rgba, width, height);
}

/** RGBA pixels packed as 3-byte RGB or 1-byte gray samples (gray reads the red channel). */
function packSamples(rgba: Uint8ClampedArray, format: 'rgb' | 'gray'): Uint8Array {
  const step = format === 'rgb' ? 3 : 1;
  const out = new Uint8Array((rgba.length / 4) * step);
  for (let from = 0, to = 0; from < rgba.length; from += 4, to += step) {
    out[to] = rgba[from] ?? 0;
    if (step === 3) {
      out[to + 1] = rgba[from + 1] ?? 0;
      out[to + 2] = rgba[from + 2] ?? 0;
    }
  }
  return out;
}

/**
 * Re-encode an image as JPEG with the worker's canvas, scaled down to `maxSide`, or hand back
 * the scaled pixels as raw samples. Returns `null` when the browser can't decode it.
 */
export const encodeImage: ImageEncoder = async (request) => {
  try {
    // PDF viewers ignore EXIF orientation, so the pixels must stay exactly as stored.
    const source =
      request.format === 'jpeg'
        ? await createImageBitmap(new Blob([request.data as Uint8Array<ArrayBuffer>]), {
            imageOrientation: 'none',
          })
        : await createImageBitmap(toImageData(request));
    const scale = Math.min(1, request.maxSide / Math.max(source.width, source.height));
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, 0, 0, width, height);
    source.close();
    if (request.output === 'pixels' && request.format !== 'jpeg') {
      const { data } = context.getImageData(0, 0, width, height);
      const format = request.format;
      return { bytes: packSamples(data, format), width, height, format };
    }
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: request.quality });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height, format: 'jpeg' };
  } catch {
    return null;
  }
};
