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

/**
 * Re-encode an image as JPEG with the worker's canvas, scaled down to `maxSide`.
 * Returns `null` when the browser can't decode it.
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
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: request.quality });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
  } catch {
    return null;
  }
};
