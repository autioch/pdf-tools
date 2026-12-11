import { describe, expect, it } from 'vitest';
import { changedPixels, comparableText, markChanges } from './differences';

const pixels = (...values: number[][]) => new Uint8ClampedArray(values.flat());
const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];

describe('changedPixels', () => {
  it('finds the pixels that clearly differ, not slight noise', () => {
    const a = pixels(WHITE, WHITE, BLACK, WHITE);
    const b = pixels(WHITE, [240, 250, 230, 255], WHITE, BLACK);
    expect(changedPixels(a, b)).toEqual([2, 3]);
    expect(changedPixels(a, a)).toEqual([]);
  });
});

describe('markChanges', () => {
  it('paints each change and the pixels around it red', () => {
    const width = 7;
    const data = new Uint8ClampedArray(width * 1 * 4).fill(255);
    markChanges(data, width, 1, [0]);
    // Pixels 0–2 are within the halo; 3 onwards stay white.
    expect([...data.slice(0, 4)]).toEqual([236, 136, 136, 255]);
    expect([...data.slice(8, 12)]).toEqual([236, 136, 136, 255]);
    expect([...data.slice(12, 16)]).toEqual([255, 255, 255, 255]);
  });
});

describe('comparableText', () => {
  it('ignores how words are spaced and broken into lines', () => {
    expect(comparableText('Total:  12\n€')).toBe(comparableText('Total: 12 €'));
    expect(comparableText('Total: 12 €')).not.toBe(comparableText('Total: 13 €'));
  });
});
