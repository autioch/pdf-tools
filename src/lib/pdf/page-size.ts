import {
  clip,
  concatTransformationMatrix,
  endPath,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  type PDFDocument,
  type PDFPage,
} from '@cantoo/pdf-lib';

/** A paper size every page can be fitted to. */
export type PageSize = 'a4' | 'letter';

/** Portrait width and height in points. */
const SIZES: Readonly<Record<PageSize, readonly [number, number]>> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

/** Pages this close to the target already are the target (rounding in other programs). */
const TOLERANCE = 1;

/** Scale, then shift, in the page's own coordinates. */
export interface Fit {
  readonly scale: number;
  readonly dx: number;
  readonly dy: number;
}

const BOXES = ['MediaBox', 'CropBox', 'BleedBox', 'TrimBox', 'ArtBox'] as const;

function moveNumbers(array: PDFArray, { scale, dx, dy }: Fit): void {
  for (let index = 0; index < array.size(); index++) {
    const value = array.lookup(index);
    if (!(value instanceof PDFNumber)) continue;
    const shift = index % 2 === 0 ? dx : dy;
    array.set(index, PDFNumber.of(value.asNumber() * scale + shift));
  }
}

/**
 * Move annotations with the content, so links, fields and highlights stay where they were drawn.
 * Their appearances are fitted to `Rect` by the viewer, so scaling the rectangle scales them.
 */
function moveAnnotations(page: PDFPage, fit: Fit): void {
  const annots = page.node.Annots();
  if (!annots) return;
  for (let index = 0; index < annots.size(); index++) {
    const annot = annots.lookup(index);
    if (!(annot instanceof PDFDict)) continue;
    for (const key of ['Rect', 'QuadPoints']) {
      const array = annot.lookup(PDFName.of(key));
      if (array instanceof PDFArray) moveNumbers(array, fit);
    }
  }
}

/**
 * Give every page the paper size `size`, in the orientation it is shown in (landscape pages
 * get landscape paper). The visible area is scaled to fit and centered; text and drawings stay
 * vector and images keep their pixels. Content outside the old crop box stays hidden. Pages
 * already that size are left alone.
 */
export function fitPages(doc: PDFDocument, size: PageSize): void {
  const [short, long] = SIZES[size];
  for (const page of doc.getPages()) {
    const { x, y, width, height } = page.getCropBox();
    const turned = page.getRotation().angle % 180 !== 0;
    const landscape = turned ? height > width : width > height;
    const shown = landscape ? [long, short] : [short, long];
    // The page's own coordinates are unturned: swap back for pages shown turned.
    const [targetWidth = 0, targetHeight = 0] = turned ? [shown[1], shown[0]] : shown;
    if (
      Math.abs(width - targetWidth) <= TOLERANCE &&
      Math.abs(height - targetHeight) <= TOLERANCE
    ) {
      continue;
    }
    const scale = Math.min(targetWidth / width, targetHeight / height);
    transformContent(doc, page, {
      scale,
      dx: (targetWidth - width * scale) / 2 - x * scale,
      dy: (targetHeight - height * scale) / 2 - y * scale,
    });
    for (const box of BOXES) page.node.delete(PDFName.of(box));
    // Set both, so a crop box inherited from a parent node can't apply.
    for (const box of ['MediaBox', 'CropBox']) {
      page.node.set(PDFName.of(box), doc.context.obj([0, 0, targetWidth, targetHeight]));
    }
  }
}

/**
 * Scale and shift a page's visible area (its crop box) by `fit`, clipping what was outside
 * it, and move its annotations along. The page's boxes are left to the caller.
 */
export function transformContent(doc: PDFDocument, page: PDFPage, fit: Fit): void {
  const { x, y, width, height } = page.getCropBox();
  page.node.normalize();
  const start = doc.context.register(
    doc.context.contentStream([
      pushGraphicsState(),
      concatTransformationMatrix(fit.scale, 0, 0, fit.scale, fit.dx, fit.dy),
      rectangle(x, y, width, height),
      clip(),
      endPath(),
    ]),
  );
  const end = doc.context.register(doc.context.contentStream([popGraphicsState()]));
  page.node.wrapContentStreams(start, end);
  moveAnnotations(page, fit);
}
