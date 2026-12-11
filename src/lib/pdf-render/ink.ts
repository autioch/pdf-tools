/**
 * Share of a page's area covered by ink, 0–1, measured on an RGBA drawing of it. A band at
 * each edge is left out: scans carry shadows, punch holes and page numbers there. Ink is any
 * pixel clearly darker or lighter than the paper, the most common shade; a page whose paper is
 * dark counts as fully inked, so a black or photo page never looks blank.
 */
export function inkShare(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  margin = 0.06,
): number {
  const left = Math.floor(width * margin);
  const top = Math.floor(height * margin);
  const right = width - left;
  const bottom = height - top;
  if (right <= left || bottom <= top) return 0;

  const shades = new Uint32Array(256);
  const luminance = new Uint8Array((right - left) * (bottom - top));
  let at = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const pixel = (y * width + x) * 4;
      const shade = Math.round(
        0.299 * (data[pixel] ?? 255) +
          0.587 * (data[pixel + 1] ?? 255) +
          0.114 * (data[pixel + 2] ?? 255),
      );
      luminance[at++] = shade;
      shades[shade] = (shades[shade] ?? 0) + 1;
    }
  }
  let paper = 255;
  for (let shade = 0; shade < 256; shade++) {
    if ((shades[shade] ?? 0) > (shades[paper] ?? 0)) paper = shade;
  }
  if (paper < PAPER_MIN) return 1;
  let ink = 0;
  for (const shade of luminance) if (Math.abs(shade - paper) > INK_CONTRAST) ink++;
  return ink / luminance.length;
}

/** Darker than this, the "paper" is a photo or a colored page, not paper. */
const PAPER_MIN = 160;
/** How far from the paper's shade a pixel must be to count as ink; leaves out scanner noise. */
const INK_CONTRAST = 48;

/**
 * Below this share of ink a page counts as blank. Measured on pages drawn 150 pixels wide: a
 * single word ("Example", a signature line) covers about 0.08–0.3% of an A4 page, scanner
 * noise and a page number in the margin nothing, so the line sits well under the smallest word.
 */
export const BLANK_INK = 0.0002;

/** True when a page drawn as RGBA pixels has next to no ink on it. */
export const looksBlank = (data: Uint8ClampedArray, width: number, height: number): boolean =>
  inkShare(data, width, height) < BLANK_INK;
