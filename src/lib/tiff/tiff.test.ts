import { describe, expect, it } from 'vitest';
import { decodeTiff } from './index';
import { makeTiff } from './test-utils';

const pixel = (rgba: Uint8Array, width: number, x: number, y: number) => [
  ...rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
];

/** 16 × 8 pixels of rgb(30, 120, 200), JPEG-compressed by Pillow: RGB, then YCbCr. */
const JPEG_RGB_TIFF =
  'SUkqADYAAAD/2P/AABEIAAgAEANSEQBHEQBCEQD/2gAMA1IARwBCAAA/APx3rn6/SCiiiv/ZCwAAAQMAAQAAABAAAAABAQMAAQAAAAgAAAACAQMAAwAAAMAAAAADAQMAAQAAAAcAAAAGAQMAAQAAAAIAAAARAQQAAQAAAAgAAAAVAQMAAQAAAAMAAAAWAQMAAQAAAAgAAAAXAQQAAQAAAC4AAAAcAQMAAQAAAAEAAABbAQcAIQEAAMYAAAAAAAAACAAIAAgA/9j/2wBDAAIBAQEBAQIBAQECAgICAgQDAgICAgUEBAMEBgUGBgYFBgYGBwkIBgcJBwYGCAsICQoKCgoKBggLDAsKDAkKCgr/xAAfAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgv/xAC1EAACAQMDAgQDBQUEBAAAAX0BAgMABBEFEiExQQYTUWEHInEUMoGRoQgjQrHBFVLR8CQzYnKCCQoWFxgZGiUmJygpKjQ1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4eLj5OXm5+jp6vHy8/T19vf4+fr/2Q==';
const JPEG_YCBCR_TIFF =
  'SUkqADYAAAD/2P/AABEIAAgAEAMBEQACEQEDEQH/2gAMAwEAAhEDEQA/APF6/tw/i8KAP//ZDQAAAQMAAQAAABAAAAABAQMAAQAAAAgAAAACAQMAAwAAANgAAAADAQMAAQAAAAcAAAAGAQMAAQAAAAYAAAARAQQAAQAAAAgAAAAVAQMAAQAAAAMAAAAWAQMAAQAAAAgAAAAXAQQAAQAAAC4AAAAcAQMAAQAAAAEAAABbAQcAPgIAAA4BAAASAgMAAgAAAAEAAQAUAgUABgAAAN4AAAAAAAAACAAIAAgAAAAAAAEAAAD/AAAAAQAAAIAAAAABAAAA/wAAAAEAAACAAAAAAQAAAP8AAAABAAAA/9j/2wBDAAIBAQEBAQIBAQECAgICAgQDAgICAgUEBAMEBgUGBgYFBgYGBwkIBgcJBwYGCAsICQoKCgoKBggLDAsKDAkKCgr/2wBDAQICAgICAgUDAwUKBwYHCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgr/xAAfAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgv/xAC1EAACAQMDAgQDBQUEBAAAAX0BAgMABBEFEiExQQYTUWEHInEUMoGRoQgjQrHBFVLR8CQzYnKCCQoWFxgZGiUmJygpKjQ1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4eLj5OXm5+jp6vHy8/T19vf4+fr/xAAfAQADAQEBAQEBAQEBAAAAAAAAAQIDBAUGBwgJCgv/xAC1EQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fr/2Q==';

describe('decodeTiff', () => {
  it.each([
    ['RGB', JPEG_RGB_TIFF],
    ['YCbCr', JPEG_YCBCR_TIFF],
  ])('reads JPEG-compressed %s pages in their true colors', (_space, base64) => {
    const [page] = [...decodeTiff(new Uint8Array(Buffer.from(base64, 'base64')))];
    const [red = 0, green = 0, blue = 0] = page ? pixel(page.rgba, 16, 5, 4) : [];
    expect(Math.abs(red - 30) + Math.abs(green - 120) + Math.abs(blue - 200)).toBeLessThan(12);
  });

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
