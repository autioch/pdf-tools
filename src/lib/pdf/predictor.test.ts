import { describe, expect, it } from 'vitest';
import { unpredict } from './predictor';

const params = (predictor: number, colors = 3, columns = 2) => ({
  predictor,
  colors,
  bitsPerComponent: 8,
  columns,
});

/** Filter rows the PNG way, one filter type per row, as an encoder would. */
function pngFilter(samples: Uint8Array, rowBytes: number, colors: number, filters: number[]) {
  const rows = samples.length / rowBytes;
  const out = new Uint8Array((rowBytes + 1) * rows);
  for (let row = 0; row < rows; row++) {
    const type = filters[row % filters.length] ?? 0;
    out[row * (rowBytes + 1)] = type;
    for (let x = 0; x < rowBytes; x++) {
      const at = row * rowBytes + x;
      const left = x >= colors ? (samples[at - colors] ?? 0) : 0;
      const up = row > 0 ? (samples[at - rowBytes] ?? 0) : 0;
      const upLeft = row > 0 && x >= colors ? (samples[at - rowBytes - colors] ?? 0) : 0;
      const p = left + up - upLeft;
      const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - upLeft)];
      const paeth = a <= b && a <= c ? left : b <= c ? up : upLeft;
      const predicted = [0, left, up, (left + up) >> 1, paeth][type] ?? 0;
      out[row * (rowBytes + 1) + 1 + x] = ((samples[at] ?? 0) - predicted) & 0xff;
    }
  }
  return out;
}

describe('unpredict', () => {
  const samples = Uint8Array.from({ length: 3 * 2 * 5 }, (_, i) => (i * 37 + 11) & 0xff);

  it('undoes every PNG row filter', () => {
    const filtered = pngFilter(samples, 6, 3, [0, 1, 2, 3, 4]);
    expect(unpredict(filtered, params(15), 5)).toEqual(samples);
  });

  it('undoes the TIFF predictor, and passes data through without one', () => {
    const tiff = samples.slice();
    for (let row = 0; row < 5; row++) {
      for (let x = 5; x >= 3; x--) {
        const at = row * 6 + x;
        tiff[at] = ((samples[at] ?? 0) - (samples[at - 3] ?? 0)) & 0xff;
      }
    }
    expect(unpredict(tiff, params(2), 5)).toEqual(samples);
    expect(unpredict(samples, params(1), 5)).toBe(samples);
  });

  it('gives up on what it can’t read', () => {
    expect(unpredict(samples, { ...params(12), bitsPerComponent: 4 }, 5)).toBeUndefined();
    expect(unpredict(samples, params(12), 5)).toBeUndefined(); // too short for filter bytes
    const filtered = pngFilter(samples, 6, 3, [0]);
    filtered[0] = 9;
    expect(unpredict(filtered, params(12), 5)).toBeUndefined();
  });
});
