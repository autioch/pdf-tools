import {
  beginMarkedContent,
  degrees,
  endMarkedContent,
  StandardFonts,
  type PDFDocument,
} from '@cantoo/pdf-lib';
import { shownPage, toPageSpace } from './page-space';

/** Where page numbers go, as the reader sees the page. */
export type PageNumberPosition = 'bottom-center' | 'bottom-right' | 'top-right';

const SIZE = 10;
const MARGIN = 24;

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
    const { rotate, width: shownWidth, height: shownHeight } = shownPage(page);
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
