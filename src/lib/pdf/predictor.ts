/** What a Flate image's `/DecodeParms` says about how its rows were filtered before deflating. */
export interface PredictorParams {
  /** 1: none; 2: TIFF; 10–15: PNG (each row starts with its own filter byte). */
  readonly predictor: number;
  readonly colors: number;
  readonly bitsPerComponent: number;
  readonly columns: number;
}

const paeth = (left: number, up: number, upLeft: number): number => {
  const estimate = left + up - upLeft;
  const toLeft = Math.abs(estimate - left);
  const toUp = Math.abs(estimate - up);
  const toUpLeft = Math.abs(estimate - upLeft);
  if (toLeft <= toUp && toLeft <= toUpLeft) return left;
  return toUp <= toUpLeft ? up : upLeft;
};

/**
 * Undo the row filters of deflated image data (PDF 32000-1, 7.4.4.4), giving plain samples.
 * Only 8-bit samples are handled, which is all the shrinking reads. Returns undefined for
 * anything else or for data that doesn't fit `rows` rows.
 */
export function unpredict(
  data: Uint8Array,
  { predictor, colors, bitsPerComponent, columns }: PredictorParams,
  rows: number,
): Uint8Array | undefined {
  if (predictor === 1) return data;
  if (bitsPerComponent !== 8 || colors < 1 || columns < 1) return undefined;
  const rowBytes = colors * columns;

  if (predictor === 2) {
    if (data.length < rowBytes * rows) return undefined;
    const out = data.slice(0, rowBytes * rows);
    for (let row = 0; row < rows; row++) {
      for (let at = row * rowBytes + colors; at < (row + 1) * rowBytes; at++) {
        out[at] = ((out[at] ?? 0) + (out[at - colors] ?? 0)) & 0xff;
      }
    }
    return out;
  }

  if (predictor < 10 || predictor > 15 || data.length < (rowBytes + 1) * rows) return undefined;
  const out = new Uint8Array(rowBytes * rows);
  for (let row = 0; row < rows; row++) {
    const filter = data[row * (rowBytes + 1)] ?? 0;
    const from = row * (rowBytes + 1) + 1;
    const to = row * rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const raw = data[from + x] ?? 0;
      const left = x >= colors ? (out[to + x - colors] ?? 0) : 0;
      const up = row > 0 ? (out[to - rowBytes + x] ?? 0) : 0;
      const upLeft = row > 0 && x >= colors ? (out[to - rowBytes + x - colors] ?? 0) : 0;
      let value: number;
      switch (filter) {
        case 0:
          value = raw;
          break;
        case 1:
          value = raw + left;
          break;
        case 2:
          value = raw + up;
          break;
        case 3:
          value = raw + ((left + up) >> 1);
          break;
        case 4:
          value = raw + paeth(left, up, upLeft);
          break;
        default:
          return undefined;
      }
      out[to + x] = value & 0xff;
    }
  }
  return out;
}
