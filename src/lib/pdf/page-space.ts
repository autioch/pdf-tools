import {
  beginMarkedContent,
  degrees,
  endMarkedContent,
  type PDFImage,
  type PDFPage,
} from '@cantoo/pdf-lib';

/** A page as the reader sees it: its turn (0, 90, 180, 270) and its shown width and height. */
export function shownPage(page: PDFPage): { rotate: number; width: number; height: number } {
  const rotate = ((page.getRotation().angle % 360) + 360) % 360;
  const box = page.getCropBox();
  const turned = rotate === 90 || rotate === 270;
  return {
    rotate,
    width: turned ? box.height : box.width,
    height: turned ? box.width : box.height,
  };
}

/**
 * Map a point measured from the bottom-left corner of the page as displayed to the page's own
 * coordinates. `/Rotate` turns the page clockwise for display, so the content has to be drawn
 * turned the other way to read upright.
 */
export function toPageSpace(page: PDFPage, rotate: number, u: number, v: number) {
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
 * Draw `image` on `page` with its lower-left corner at (`u`, `v`) of the page as shown, turned
 * `angle` degrees counterclockwise from upright. Marked as an artifact, so screen readers and
 * tagged-PDF tools skip it.
 */
export function drawUpright(
  page: PDFPage,
  image: PDFImage,
  place: { u: number; v: number; width: number; height: number; angle?: number },
  opacity?: number,
): void {
  const { rotate } = shownPage(page);
  page.pushOperators(beginMarkedContent('Artifact'));
  page.drawImage(image, {
    ...toPageSpace(page, rotate, place.u, place.v),
    width: place.width,
    height: place.height,
    rotate: degrees((place.angle ?? 0) + rotate),
    ...(opacity !== undefined && { opacity }),
  });
  page.pushOperators(endMarkedContent());
}
