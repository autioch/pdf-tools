import type { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import { transformContent } from './page-size';
import { shownPage } from './page-space';

/** Each side's margin in points, as the page is shown (after its rotation). */
interface MarginSides {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/**
 * `add`: a white margin round the content, which shrinks to make room; the page keeps its
 * size. `trim`: hide this much of each edge (the crop box), which stays in the file.
 */
export interface Margins extends MarginSides {
  readonly mode: 'add' | 'trim';
}

/** The content that's left must be at least this share of the page, in each direction. */
const MIN_SHARE = 0.1;

/**
 * Turn margins given as the page is shown into the page's own sides. `/Rotate` turns the page
 * clockwise for display: at 90°, the page's left edge shows at the top.
 */
function pageSides(margins: MarginSides, rotate: number): MarginSides {
  const { top, right, bottom, left } = margins;
  switch (rotate) {
    case 90:
      return { top: right, right: bottom, bottom: left, left: top };
    case 180:
      return { top: bottom, right: left, bottom: top, left: right };
    case 270:
      return { top: left, right: top, bottom: right, left: bottom };
    default:
      return margins;
  }
}

/** Margins that leave too little of the page are reduced, keeping their proportions. */
function limit(sides: MarginSides, width: number, height: number): MarginSides {
  const across = sides.left + sides.right;
  const down = sides.top + sides.bottom;
  const room = Math.min(
    across > 0 ? (width * (1 - MIN_SHARE)) / across : 1,
    down > 0 ? (height * (1 - MIN_SHARE)) / down : 1,
    1,
  );
  return {
    top: sides.top * room,
    right: sides.right * room,
    bottom: sides.bottom * room,
    left: sides.left * room,
  };
}

function addMargin(doc: PDFDocument, page: PDFPage, sides: MarginSides): void {
  const { x, y, width, height } = page.getCropBox();
  const roomWidth = width - sides.left - sides.right;
  const roomHeight = height - sides.top - sides.bottom;
  const scale = Math.min(roomWidth / width, roomHeight / height);
  // Centered in the room left, so an uneven page shape doesn't pile the space on one side.
  transformContent(doc, page, {
    scale,
    dx: x + sides.left + (roomWidth - width * scale) / 2 - x * scale,
    dy: y + sides.bottom + (roomHeight - height * scale) / 2 - y * scale,
  });
}

function trimMargin(page: PDFPage, sides: MarginSides): void {
  const { x, y, width, height } = page.getCropBox();
  page.setCropBox(
    x + sides.left,
    y + sides.bottom,
    width - sides.left - sides.right,
    height - sides.top - sides.bottom,
  );
}

/** Add or trim margins on every page of `doc`, in place. */
export function applyMargins(doc: PDFDocument, margins: Margins): void {
  for (const page of doc.getPages()) {
    const { rotate } = shownPage(page);
    const { width, height } = page.getCropBox();
    const sides = limit(pageSides(margins, rotate), width, height);
    if (margins.mode === 'add') addMargin(doc, page, sides);
    else trimMargin(page, sides);
  }
}
