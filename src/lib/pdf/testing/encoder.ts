import { createCanvas, ImageData, loadImage, type Canvas, type Image } from '@napi-rs/canvas';
import type { ImageEncoder } from '../compress-images';

/**
 * The worker's JPEG encoder (src/lib/pdf-worker/image-encoder.ts) rebuilt on a Node canvas, so
 * shrinking runs in unit tests on real images. Returns `null` when the image can't be decoded,
 * like the browser one.
 */
export const nodeEncoder: ImageEncoder = async ({
  data,
  format,
  width,
  height,
  maxSide,
  quality,
  output,
}) => {
  try {
    let source: Image | Canvas;
    if (format === 'jpeg') {
      source = await loadImage(Buffer.from(data));
    } else {
      const rgba = new Uint8ClampedArray(width * height * 4);
      const step = format === 'rgb' ? 3 : 1;
      for (let pixel = 0, from = 0; pixel < width * height; pixel++, from += step) {
        for (let channel = 0; channel < 3; channel++) {
          rgba[pixel * 4 + channel] = data[from + (step === 3 ? channel : 0)] ?? 0;
        }
        rgba[pixel * 4 + 3] = 255;
      }
      source = createCanvas(width, height);
      source.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
    }
    const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
    const w = Math.max(1, Math.round(source.width * scale));
    const h = Math.max(1, Math.round(source.height * scale));
    const canvas = createCanvas(w, h);
    const context = canvas.getContext('2d');
    context.drawImage(source, 0, 0, w, h);
    if (output === 'pixels' && format !== 'jpeg') {
      const rgba = context.getImageData(0, 0, w, h).data;
      const step = format === 'rgb' ? 3 : 1;
      const samples = new Uint8Array(w * h * step);
      for (let pixel = 0; pixel < w * h; pixel++) {
        for (let channel = 0; channel < step; channel++) {
          samples[pixel * step + channel] = rgba[pixel * 4 + channel] ?? 0;
        }
      }
      return { bytes: samples, width: w, height: h, format };
    }
    const bytes = await canvas.encode('jpeg', Math.round(quality * 100));
    return { bytes: new Uint8Array(bytes), width: w, height: h, format: 'jpeg' };
  } catch {
    return null;
  }
};
