import { describe, expect, it } from 'vitest';
import { inkShare, looksBlank } from './ink';

const W = 150;
const H = 212;

/** A page of one shade, with `paint` called for each pixel to change it. */
function page(shade: number, paint?: (x: number, y: number) => number | undefined) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const value = paint?.(x, y) ?? shade;
      data.set([value, value, value, 255], (y * W + x) * 4);
    }
  }
  return data;
}

/** Deterministic noise in [-amount, amount]. */
const noise = (x: number, y: number, amount: number) =>
  Math.round((((x * 7919 + y * 104729) % 1000) / 1000) * 2 * amount - amount);

describe('inkShare', () => {
  it('finds no ink on white paper or on a noisy grey scan with dark edges', () => {
    expect(inkShare(page(255), W, H)).toBe(0);
    const scan = page(232, (x, y) => {
      // Shadows along the edges and a page number at the bottom, inside the margin band.
      if (x < 5 || y < 6 || x > W - 6) return 60;
      if (y > H - 8 && x > 70 && x < 78) return 20;
      return 232 + noise(x, y, 14);
    });
    expect(looksBlank(scan, W, H)).toBe(true);
  });

  it('sees a single short word, as on a page holding only a signature', () => {
    // About 18×4 pixels of grey letters, as one word draws at this size.
    const word = page(255, (x, y) =>
      x >= 30 && x < 48 && y >= 40 && y < 44 && (x + y) % 2 === 0 ? 40 : undefined,
    );
    expect(inkShare(word, W, H)).toBeGreaterThan(0.0005);
    expect(looksBlank(word, W, H)).toBe(false);
  });

  it('never calls a dark or photo page blank', () => {
    expect(inkShare(page(20), W, H)).toBe(1);
    expect(looksBlank(page(120), W, H)).toBe(false);
  });

  it('counts light marks on light paper as ink, as well as dark ones', () => {
    const marked = page(200, (x, y) => (x > 40 && x < 60 && y > 40 && y < 60 ? 255 : undefined));
    expect(inkShare(marked, W, H)).toBeGreaterThan(0.01);
  });
});
