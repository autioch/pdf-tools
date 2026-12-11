import { describe, expect, it } from 'vitest';
import { placeStamp } from './stamp-place';

describe('placeStamp', () => {
  it('sizes the image by the page width and keeps it inside the margins', () => {
    expect(placeStamp({ width: 600, height: 800 }, 2, 'bottom-right', 0.25)).toEqual({
      u: 600 - 36 - 150,
      v: 36,
      width: 150,
      height: 75,
    });
    // A tall image on a short page shrinks to fit between the top and bottom margins.
    const tall = placeStamp({ width: 600, height: 200 }, 0.5, 'top-right', 0.5);
    expect(tall.height).toBeCloseTo(200 - 72);
    expect(tall.v).toBeCloseTo(36);
  });
});
