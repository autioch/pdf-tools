import type { PdfPageSize } from './types';

const MM_PER_POINT = 25.4 / 72;
/** Real-world PDFs are rarely exact; 2 mm absorbs rounding from different tools. */
const TOLERANCE_MM = 2;

/** Standard sizes in portrait orientation, in millimetres. */
const PAPER_SIZES: readonly [name: string, width: number, height: number][] = [
  ['A3', 297, 420],
  ['A4', 210, 297],
  ['A5', 148, 210],
  ['A6', 105, 148],
  ['Letter', 215.9, 279.4],
  ['Legal', 215.9, 355.6],
  ['Tabloid', 279.4, 431.8],
];

type PageSize = Omit<PdfPageSize, 'count'>;

/** Describe a page size given in PDF points (1/72 inch), as displayed (rotation applied). */
export function describePageSize(widthPt: number, heightPt: number): PageSize {
  const widthMm = Math.round(widthPt * MM_PER_POINT);
  const heightMm = Math.round(heightPt * MM_PER_POINT);
  const short = Math.min(widthPt, heightPt) * MM_PER_POINT;
  const long = Math.max(widthPt, heightPt) * MM_PER_POINT;
  const match = PAPER_SIZES.find(
    ([, w, h]) => Math.abs(w - short) <= TOLERANCE_MM && Math.abs(h - long) <= TOLERANCE_MM,
  );
  const orientation =
    Math.abs(widthMm - heightMm) <= TOLERANCE_MM
      ? 'square'
      : widthMm > heightMm
        ? 'landscape'
        : 'portrait';
  return { name: match?.[0] ?? null, orientation, widthMm, heightMm };
}

/** Group pages by size, most common first. */
export function summarizePageSizes(
  pages: readonly { width: number; height: number }[],
): PdfPageSize[] {
  const groups = new Map<string, PdfPageSize>();
  for (const { width, height } of pages) {
    const size = describePageSize(width, height);
    const key = `${size.name ?? `${size.widthMm}x${size.heightMm}`}-${size.orientation}`;
    const group = groups.get(key);
    groups.set(key, group ? { ...group, count: group.count + 1 } : { ...size, count: 1 });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}
