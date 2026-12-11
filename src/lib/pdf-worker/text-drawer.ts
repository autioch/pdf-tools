/// <reference lib="webworker" />
import type { TextDrawer } from '@lib/pdf';

/** Letter height in pixels: sharp when the text spans a whole page in print. */
const FONT_SIZE = 160;
/** Widest canvas drawn; longer text gets smaller letters. */
const MAX_WIDTH = 4096;
const COLOR = '#404040';

let last: { text: string; png: Promise<Uint8Array> } | undefined;

async function draw(text: string): Promise<Uint8Array> {
  const measure = new OffscreenCanvas(1, 1).getContext('2d');
  if (!measure) throw new Error('This browser can’t draw text in the background.');
  const font = (size: number) => `bold ${size}px sans-serif`;
  measure.font = font(FONT_SIZE);
  const natural = measure.measureText(text).width;
  const size = Math.max(1, Math.floor(Math.min(FONT_SIZE, (FONT_SIZE * MAX_WIDTH) / natural)));
  measure.font = font(size);
  const metrics = measure.measureText(text);
  // Room for letters that reach past their box (italic system fonts, accents, descenders).
  const pad = Math.ceil(size * 0.1);
  const ascent = Math.ceil(metrics.actualBoundingBoxAscent);
  const descent = Math.ceil(metrics.actualBoundingBoxDescent);
  const left = Math.ceil(metrics.actualBoundingBoxLeft);
  const width = Math.max(1, left + Math.ceil(metrics.actualBoundingBoxRight) + 2 * pad);
  const height = Math.max(1, ascent + descent + 2 * pad);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser can’t draw text in the background.');
  context.font = font(size);
  context.fillStyle = COLOR;
  context.fillText(text, pad + left, pad + ascent);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Draw watermark text as a transparent PNG with the system sans-serif font, so any script
 * works without shipping a font. Split calls it once per part, so the last drawing is reused.
 */
export const drawText: TextDrawer = (text) => {
  if (last?.text !== text) last = { text, png: draw(text) };
  // A copy: pdf-lib may keep the bytes it embeds.
  return last.png.then((png) => png.slice());
};
