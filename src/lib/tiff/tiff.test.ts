import { describe, expect, it } from 'vitest';
import { decodeTiff } from './index';
import { makeTiff } from './test-utils';

const pixel = (rgba: Uint8Array, width: number, x: number, y: number) => [
  ...rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
];

describe('decodeTiff', () => {
  it('reads every page with its size, resolution and colors', () => {
    const pages = [
      ...decodeTiff(
        makeTiff([
          { width: 4, height: 3, fill: [200, 10, 20], dpi: 300 },
          { width: 16, height: 2, fill: 'bilevel', dpi: 200 },
        ]),
      ),
    ];
    expect(
      pages.map(({ width, height, dpi, bilevel }) => ({ width, height, dpi, bilevel })),
    ).toEqual([
      { width: 4, height: 3, dpi: 300, bilevel: false },
      { width: 16, height: 2, dpi: 200, bilevel: true },
    ]);
    const [color, fax] = pages;
    expect(color && pixel(color.rgba, 4, 3, 2)).toEqual([200, 10, 20, 255]);
    expect(fax && pixel(fax.rgba, 16, 0, 1)).toEqual([0, 0, 0, 255]);
    expect(fax && pixel(fax.rgba, 16, 15, 1)).toEqual([255, 255, 255, 255]);
  });

  it('skips previews and leaves the resolution out when the file gives none', () => {
    const pages = [
      ...decodeTiff(
        makeTiff([
          { width: 2, height: 2, fill: [0, 0, 0] },
          { width: 1, height: 1, fill: [0, 0, 0], preview: true },
        ]),
      ),
    ];
    expect(pages).toHaveLength(1);
    expect(pages[0]?.dpi).toBeUndefined();
  });

  it('throws on bytes that aren’t a TIFF image', () => {
    expect(() => [...decodeTiff(new Uint8Array([0x49, 0x49, 42, 0, 0, 0, 0, 0]))]).toThrow();
    expect(() => [...decodeTiff(new Uint8Array([1, 2, 3]))]).toThrow();
  });

  it('stops at a damaged file whose pages point back in a loop', () => {
    const bytes = makeTiff([{ width: 1, height: 1, fill: [0, 0, 0] }]);
    const view = new DataView(bytes.buffer);
    const first = view.getUint32(4, true);
    const end = first + 2 + view.getUint16(first, true) * 12;
    view.setUint32(end, first, true);
    expect(() => [...decodeTiff(bytes)]).toThrow('damaged');
  });
});
