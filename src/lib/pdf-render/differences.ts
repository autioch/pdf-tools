/**
 * Pixel comparison of two drawings of the same size, as RGBA. Pure: the render worker draws the
 * pages, this only looks at the pixels.
 */

/** Channel difference that counts as a change: anti-aliasing and JPEG noise stay below it. */
const CHANGED = 48;

/** How far, in pixels, a change is painted around itself, so a changed comma still shows. */
const HALO = 2;

/** Red laid over a change, and how much of it covers the pixel underneath. */
const RED = [220, 38, 38] as const;
const COVER = 0.55;

/** Offsets of the pixels whose channels differ by more than {@link CHANGED}. */
export function changedPixels(a: Uint8ClampedArray, b: Uint8ClampedArray): number[] {
  const changed: number[] = [];
  const length = Math.min(a.length, b.length);
  for (let at = 0; at < length; at += 4) {
    if (
      Math.abs((a[at] ?? 0) - (b[at] ?? 0)) > CHANGED ||
      Math.abs((a[at + 1] ?? 0) - (b[at + 1] ?? 0)) > CHANGED ||
      Math.abs((a[at + 2] ?? 0) - (b[at + 2] ?? 0)) > CHANGED
    ) {
      changed.push(at / 4);
    }
  }
  return changed;
}

/** Tint the changed pixels (from {@link changedPixels}) and a small halo around each red. */
export function markChanges(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  changed: readonly number[],
): void {
  const marked = new Uint8Array(width * height);
  for (const pixel of changed) {
    const x = pixel % width;
    const y = (pixel - x) / width;
    for (let dy = -HALO; dy <= HALO; dy++) {
      const row = y + dy;
      if (row < 0 || row >= height) continue;
      for (let dx = -HALO; dx <= HALO; dx++) {
        const column = x + dx;
        if (column >= 0 && column < width) marked[row * width + column] = 1;
      }
    }
  }
  marked.forEach((isMarked, pixel) => {
    if (!isMarked) return;
    for (const [channel, red] of RED.entries()) {
      const at = pixel * 4 + channel;
      data[at] = (data[at] ?? 0) * (1 - COVER) + red * COVER;
    }
  });
}

/** Text as compared: whitespace left out, because files lay out the same words differently. */
export const comparableText = (text: string): string => text.replace(/\s+/g, '');
