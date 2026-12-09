import {
  beginMarkedContent,
  degrees,
  endMarkedContent,
  StandardFonts,
  type PDFDocument,
  type PDFPage,
} from '@cantoo/pdf-lib';

/** Where page numbers go, as the reader sees the page. */
export type PageNumberPosition = 'bottom-center' | 'bottom-right' | 'top-right';

const SIZE = 10;
const MARGIN = 24;

/**
 * Map a point measured from the bottom-left corner of the page as displayed to the page's own
 * coordinates. `/Rotate` turns the page clockwise for display, so the content has to be drawn
 * turned the other way to read upright.
 */
function toPageSpace(page: PDFPage, rotate: number, u: number, v: number) {
  const { x, y, width, height } = page.getCropBox();
  switch (rotate) {
    case 90:
      return { x: x + width - v, y: y + u };
    case 180:
      return { x: x + width - u, y: y + height - v };
    case 270:
      return { x: x + v, y: y + height - u };
    default:
      return { x: x + u, y: y + v };
  }
}

/**
 * Number every page of `doc` from 1, in Helvetica (a font every viewer has, so nothing is
 * embedded), upright and inside the visible area whatever the page's rotation and crop box.
 * Marked as an artifact, so screen readers and tagged-PDF tools skip it.
 */
export function addPageNumbers(doc: PDFDocument, position: PageNumberPosition): void {
  const font = doc.embedStandardFont(StandardFonts.Helvetica);
  const capHeight = font.heightAtSize(SIZE, { descender: false });
  for (const [index, page] of doc.getPages().entries()) {
    const text = String(index + 1);
    const rotate = (((page.getRotation().angle % 360) + 360) % 360) as number;
    const box = page.getCropBox();
    const turned = rotate === 90 || rotate === 270;
    const shownWidth = turned ? box.height : box.width;
    const shownHeight = turned ? box.width : box.height;
    const textWidth = font.widthOfTextAtSize(text, SIZE);
    const u =
      position === 'bottom-center' ? (shownWidth - textWidth) / 2 : shownWidth - MARGIN - textWidth;
    const v = position === 'top-right' ? shownHeight - MARGIN - capHeight : MARGIN;
    const at = toPageSpace(page, rotate, u, v);
    page.pushOperators(beginMarkedContent('Artifact'));
    page.drawText(text, { ...at, size: SIZE, font, rotate: degrees(rotate) });
    page.pushOperators(endMarkedContent());
  }
}
