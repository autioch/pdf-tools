/**
 * Signature and stamp images on the main thread: turned into a PNG for the PDF, and drawn on a
 * page for the preview. Loaded only once someone adds one.
 */
import { readBytes } from '@lib/files';
import type { Rotation, Stamp } from '@lib/pdf';
import type { PageRenderer } from '@lib/pdf-render';
import { placeStamp, type StampSpot } from '@shared';
import { itemStamp, pdfBlob, type MergeItem, type ReadyItem } from './state';

/** Pixels a point for the preview: an A4 page about 390 pixels wide (sharp on 2× screens). */
const PREVIEW_SCALE = 0.65;
/** Device pixels the preview is shown wide (192 CSS pixels on a 2× screen). */
const PREVIEW_WIDTH = 384;
/** Tiny pages stop growing here. */
const MAX_PREVIEW_SCALE = 8;
/** Longest side kept: about 5 cm wide at 300 dpi, plenty for a signature on a page. */
const MAX_SIDE = 1200;
/** Lighter than this (0–255) turns fully see-through; darker than `INK`, stays as it is. */
const PAPER = 225;
const INK = 160;

/** Make paper-colored pixels see-through, fading in between so the ink keeps soft edges. */
export function clearPaper(pixels: Uint8ClampedArray): void {
  for (let at = 0; at < pixels.length; at += 4) {
    const light =
      0.299 * (pixels[at] ?? 0) + 0.587 * (pixels[at + 1] ?? 0) + 0.114 * (pixels[at + 2] ?? 0);
    if (light <= INK) continue;
    const keep = light >= PAPER ? 0 : (PAPER - light) / (PAPER - INK);
    pixels[at + 3] = Math.round((pixels[at + 3] ?? 255) * keep);
  }
}

/**
 * The image upright (as its EXIF says), at most 1200 pixels on its longest side, as a PNG and
 * as a bitmap for the preview. Throws when the browser can't decode it.
 */
async function stampImage(
  file: Blob,
  removeWhite: boolean,
): Promise<{ png: Uint8Array; bitmap: ImageBitmap }> {
  const source = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser can’t draw images.');
  context.drawImage(source, 0, 0, width, height);
  source.close();
  if (removeWhite) {
    const pixels = context.getImageData(0, 0, width, height);
    clearPaper(pixels.data);
    context.putImageData(pixels, 0, 0);
  }
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return { png: new Uint8Array(await blob.arrayBuffer()), bitmap: canvas.transferToImageBitmap() };
}

/**
 * The page as it will be saved: `page` (drawn at `scale` pixels a point) turned a further
 * `turn`, with `stamp` where the PDF gets it, outlined so the spot shows on any page.
 */
function stampPreview(
  page: ImageBitmap,
  scale: number,
  turn: Rotation,
  stamp: ImageBitmap,
  spot: StampSpot,
  size: number,
): ImageBitmap {
  const sideways = turn === 90 || turn === 270;
  const width = sideways ? page.height : page.width;
  const height = sideways ? page.width : page.height;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser can’t draw images.');
  context.translate(width / 2, height / 2);
  context.rotate((turn * Math.PI) / 180);
  context.drawImage(page, -page.width / 2, -page.height / 2);
  context.setTransform(1, 0, 0, 1, 0, 0);
  const shown = { width: width / scale, height: height / scale };
  const place = placeStamp(shown, stamp.width / stamp.height, spot, size / 100);
  // The PDF measures from the bottom; the canvas from the top.
  const x = place.u * scale;
  const y = (shown.height - place.v - place.height) * scale;
  const w = place.width * scale;
  const h = place.height * scale;
  context.drawImage(stamp, x, y, w, h);
  context.strokeStyle = '#2563eb';
  context.setLineDash([4, 3]);
  context.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
  return canvas.transferToImageBitmap();
}

/** An item's signature or stamp as the PDF worker takes it, or undefined when it has none. */
export async function stampSource(item: ReadyItem): Promise<Stamp | undefined> {
  const target = itemStamp(item);
  if (!item.stamp || !target?.ok || target.pages.length === 0) return undefined;
  const { png, bitmap } = await stampImage(item.stamp.image, item.stamp.removeWhite);
  bitmap.close();
  return {
    image: png,
    pages: target.pages.map((page) => page - 1),
    spot: item.stamp.spot,
    size: item.stamp.size / 100,
  };
}

export interface StampPreviews {
  /** The page that gets the item's image, with it in place, or null when there's none. */
  preview(item: ReadyItem): Promise<ImageBitmap | null>;
  /** Let go of the drawings of items that no longer have an image. */
  prune(items: readonly MergeItem[]): void;
}

/** Previews that keep the last page and image drawn per item, so moving the image is quick. */
export function createStampPreviews(renderer: PageRenderer): StampPreviews {
  const pages = new Map<string, { key: string; bitmap: ImageBitmap; scale: number }>();
  const images = new Map<string, { image: File; removeWhite: boolean; bitmap: ImageBitmap }>();
  return {
    async preview(item) {
      const target = itemStamp(item);
      const page = target?.ok ? target.pages[0] : undefined;
      const { stamp, id } = item;
      if (page === undefined || !stamp) return null;
      try {
        let image = images.get(id);
        if (image?.image !== stamp.image || image.removeWhite !== stamp.removeWhite) {
          const { bitmap } = await stampImage(stamp.image, stamp.removeWhite);
          image?.bitmap.close();
          image = { image: stamp.image, removeWhite: stamp.removeWhite, bitmap };
          images.set(id, image);
        }
        // An image's page is drawn again when its fit changes.
        const key = `${page} ${item.fit ?? ''}`;
        let drawn = pages.get(id);
        if (drawn?.key !== key) {
          const doc = `${id}:stamp`;
          await renderer.open(doc, await readBytes(pdfBlob(item)), item.password);
          try {
            let scale = PREVIEW_SCALE;
            let bitmap = await renderer.renderAtScale(doc, page, scale);
            // A page far from A4 in size is drawn again, about as wide as the preview shows it.
            if (bitmap.width < PREVIEW_WIDTH / 2 || bitmap.width > PREVIEW_WIDTH * 2) {
              scale = Math.min(MAX_PREVIEW_SCALE, (scale * PREVIEW_WIDTH) / bitmap.width);
              bitmap.close();
              bitmap = await renderer.renderAtScale(doc, page, scale);
            }
            drawn?.bitmap.close();
            drawn = { key, bitmap, scale };
            pages.set(id, drawn);
          } finally {
            renderer.release(doc);
          }
        }
        const turn = item.rotations?.[page] ?? 0;
        return stampPreview(
          drawn.bitmap,
          PREVIEW_SCALE,
          turn,
          image.bitmap,
          stamp.spot,
          stamp.size,
        );
      } catch {
        return null;
      }
    },
    prune(items) {
      const kept = new Set(items.filter((item) => item.stamp).map((item) => item.id));
      for (const cache of [pages, images]) {
        for (const [id, entry] of cache) {
          if (kept.has(id)) continue;
          entry.bitmap.close();
          cache.delete(id);
        }
      }
    },
  };
}
