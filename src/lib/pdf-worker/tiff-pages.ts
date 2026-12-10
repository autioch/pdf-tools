/// <reference lib="webworker" />
import type { PageImage } from '@lib/pdf';
import type { TiffPage } from '@lib/tiff';

/** Safari's canvas limit (16.7 megapixels); bigger pages are scaled down to fit. */
const MAX_PIXELS = 4096 * 4096;

/** One decoded page as PNG (black and white, stays sharp) or JPEG (gray and color). */
async function encodePage(page: TiffPage): Promise<PageImage> {
  const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (page.width * page.height)));
  const width = Math.max(1, Math.floor(page.width * scale));
  const height = Math.max(1, Math.floor(page.height * scale));
  const pixels = new Uint8ClampedArray(page.rgba.buffer, page.rgba.byteOffset, page.rgba.length);
  const bitmap = await createImageBitmap(new ImageData(pixels, page.width, page.height));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas.');
  // See-through parts go on white, like paper.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const kind = page.bilevel ? 'png' : 'jpeg';
  const blob = await canvas.convertToBlob(
    kind === 'png' ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.92 },
  );
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    kind,
    dpi: page.dpi === undefined ? undefined : page.dpi * (width / page.width),
  };
}

/**
 * Every page of a TIFF file as an image PDF can hold. The decoder loads on first use, so
 * people who never add a TIFF file never download it.
 */
export async function tiffPages(bytes: Uint8Array): Promise<PageImage[]> {
  const { decodeTiff } = await import('@lib/tiff');
  const images: PageImage[] = [];
  for (const page of decodeTiff(bytes)) images.push(await encodePage(page));
  return images;
}
