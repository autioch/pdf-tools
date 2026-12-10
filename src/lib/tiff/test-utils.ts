/** A page for {@link makeTiff}: one solid color, or black and white halves for a bilevel page. */
export interface TestTiffPage {
  readonly width: number;
  readonly height: number;
  readonly fill: readonly [number, number, number] | 'bilevel';
  readonly dpi?: number;
  /** Mark the page as a preview of another (NewSubfileType 1). */
  readonly preview?: boolean;
}

const SHORT = 3;
const LONG = 4;
const RATIONAL = 5;

/** An uncompressed, little-endian, multi-page TIFF file, for tests. */
export function makeTiff(pages: readonly TestTiffPage[]): Uint8Array {
  const bytes: number[] = [];
  const u16 = (value: number) => bytes.push(value & 0xff, (value >> 8) & 0xff);
  const u32 = (value: number) => {
    u16(value & 0xffff);
    u16(value >>> 16);
  };
  const setU32 = (at: number, value: number) => {
    for (let i = 0; i < 4; i++) bytes[at + i] = (value >>> (8 * i)) & 0xff;
  };
  bytes.push(0x49, 0x49, 42, 0);
  let nextIfdPointer = bytes.length;
  u32(0);

  for (const page of pages) {
    const bilevel = page.fill === 'bilevel';
    const pixelsAt = bytes.length;
    if (page.fill === 'bilevel') {
      // WhiteIsZero: set bits are black; the left half of each row is black.
      const rowBytes = Math.ceil(page.width / 8);
      for (let y = 0; y < page.height; y++) {
        const row = new Array<number>(rowBytes).fill(0);
        for (let x = 0; x < page.width / 2; x++)
          row[x >> 3] = (row[x >> 3] ?? 0) | (0x80 >> (x & 7));
        bytes.push(...row);
      }
    } else {
      for (let i = 0; i < page.width * page.height; i++) bytes.push(...page.fill);
    }
    const pixelBytes = bytes.length - pixelsAt;
    const bitsAt = bytes.length;
    u16(8);
    u16(8);
    u16(8);
    const resolutionAt = bytes.length;
    u32(page.dpi ?? 72);
    u32(1);

    if (bytes.length % 2) bytes.push(0);
    setU32(nextIfdPointer, bytes.length);
    const entries: [tag: number, type: number, count: number, value: number][] = [
      [254, LONG, 1, page.preview ? 1 : 0],
      [256, LONG, 1, page.width],
      [257, LONG, 1, page.height],
      bilevel ? [258, SHORT, 1, 1] : [258, SHORT, 3, bitsAt],
      [259, SHORT, 1, 1],
      [262, SHORT, 1, bilevel ? 0 : 2],
      [273, LONG, 1, pixelsAt],
      [277, SHORT, 1, bilevel ? 1 : 3],
      [278, LONG, 1, page.height],
      [279, LONG, 1, pixelBytes],
      [282, RATIONAL, 1, resolutionAt],
      [283, RATIONAL, 1, resolutionAt],
      [296, SHORT, 1, page.dpi ? 2 : 1],
    ];
    u16(entries.length);
    for (const [tag, type, count, value] of entries) {
      u16(tag);
      u16(type);
      u32(count);
      if (type === SHORT && count === 1) {
        u16(value);
        u16(0);
      } else {
        u32(value);
      }
    }
    nextIfdPointer = bytes.length;
    u32(0);
  }
  return new Uint8Array(bytes);
}
