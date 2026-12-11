import type { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import { placeStamp, type StampSpot } from '@shared';
import { drawUpright, shownPage } from './page-space';

/** An image laid on some pages of one file. */
export interface Stamp {
  /** A PNG; transparent parts let the page show through. */
  readonly image: Uint8Array;
  /** Zero-based page indices of the source to put it on. */
  readonly pages: readonly number[];
  readonly spot: StampSpot;
  /** Width as a share of the page's width as shown, from 0 to 1. */
  readonly size: number;
}

/**
 * Draw `stamp` upright on the copies of its pages: `copies[i]` is the copy of source page
 * `indices[i]`. Stored once however many pages show it; it becomes part of the page, as on
 * paper.
 */
export async function addStamp(
  doc: PDFDocument,
  stamp: Stamp,
  indices: readonly number[],
  copies: readonly PDFPage[],
): Promise<void> {
  const wanted = new Set(stamp.pages);
  const pages = copies.filter((_, position) => wanted.has(indices[position] ?? -1));
  if (pages.length === 0) return;
  const image = await doc.embedPng(stamp.image);
  const ratio = image.width / image.height;
  for (const page of pages) {
    drawUpright(page, image, placeStamp(shownPage(page), ratio, stamp.spot, stamp.size));
  }
}
