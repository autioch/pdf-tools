import { beginMarkedContent, degrees, endMarkedContent, type PDFDocument } from '@cantoo/pdf-lib';
import { shownPage, toPageSpace } from './page-space';

/** Where the watermark goes, as the reader sees the page. */
export type WatermarkPosition = 'diagonal' | 'bottom';

/** How much the watermark covers what's under it. */
export type WatermarkStrength = 'light' | 'medium' | 'strong';

export interface Watermark {
  readonly text: string;
  readonly position: WatermarkPosition;
  readonly strength: WatermarkStrength;
}

/**
 * Draws `text` as a transparent PNG (gray letters, nothing around them). Needs a canvas, so the
 * worker supplies it; the system font draws any language without embedding a font file.
 */
export type TextDrawer = (text: string) => Promise<Uint8Array>;

const OPACITY: Readonly<Record<WatermarkStrength, number>> = {
  light: 0.15,
  medium: 0.3,
  strong: 0.5,
};

/** Share of the page's diagonal the text spans at most. */
const DIAGONAL_SPAN = 0.7;
/** Tallest the diagonal text gets, as a share of the page's shorter side. */
const DIAGONAL_HEIGHT = 0.2;
/** Height of the text along the bottom, in points, and the most of the width it may take. */
const BOTTOM_HEIGHT = 16;
const BOTTOM_SPAN = 0.8;
/** Above the page numbers, which sit 24 points from the edge. */
const BOTTOM_MARGIN = 40;

/** Where to draw the image on a page shown `width` × `height`: lower-left corner, size, turn. */
export function placeWatermark(
  shown: { readonly width: number; readonly height: number },
  ratio: number,
  position: WatermarkPosition,
): { u: number; v: number; width: number; height: number; angle: number } {
  const diagonal = position === 'diagonal';
  const angle = diagonal ? Math.atan2(shown.height, shown.width) : 0;
  const width = diagonal
    ? Math.min(
        DIAGONAL_SPAN * Math.hypot(shown.width, shown.height),
        DIAGONAL_HEIGHT * Math.min(shown.width, shown.height) * ratio,
      )
    : Math.min(BOTTOM_SPAN * shown.width, BOTTOM_HEIGHT * ratio);
  const height = width / ratio;
  const center = diagonal
    ? { u: shown.width / 2, v: shown.height / 2 }
    : { u: shown.width / 2, v: BOTTOM_MARGIN + height / 2 };
  // pdf-lib turns an image about its lower-left corner, so start from the corner that puts the
  // middle of the turned image on `center`.
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    u: center.u - (width / 2) * cos + (height / 2) * sin,
    v: center.v - (width / 2) * sin - (height / 2) * cos,
    width,
    height,
    angle,
  };
}

/**
 * Lay `watermark` over every page of `doc`: one image, stored once, drawn upright on each page
 * whatever its rotation and crop box. Marked as an artifact, so screen readers skip it.
 */
export async function addWatermark(
  doc: PDFDocument,
  watermark: Watermark,
  drawText: TextDrawer,
): Promise<void> {
  const image = await doc.embedPng(await drawText(watermark.text));
  const ratio = image.width / image.height;
  const opacity = OPACITY[watermark.strength];
  for (const page of doc.getPages()) {
    const shown = shownPage(page);
    const { u, v, width, height, angle } = placeWatermark(shown, ratio, watermark.position);
    page.pushOperators(beginMarkedContent('Artifact'));
    page.drawImage(image, {
      ...toPageSpace(page, shown.rotate, u, v),
      width,
      height,
      opacity,
      rotate: degrees((angle * 180) / Math.PI + shown.rotate),
    });
    page.pushOperators(endMarkedContent());
  }
}
