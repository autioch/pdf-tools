import { describe, expect, it } from 'vitest';
import { clearPaper } from './stamp-image';

describe('clearPaper', () => {
  it('makes paper see-through, keeps ink, and fades what lies between', () => {
    const pixels = new Uint8ClampedArray([
      250,
      250,
      245,
      255, // paper
      20,
      30,
      120,
      255, // blue ink
      192,
      192,
      192,
      255, // the edge of a stroke
    ]);
    clearPaper(pixels);
    expect(pixels[3]).toBe(0);
    expect(pixels[7]).toBe(255);
    expect(pixels[11]).toBeGreaterThan(0);
    expect(pixels[11]).toBeLessThan(255);
  });
});
