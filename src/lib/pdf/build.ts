import { degrees, type PDFDocument, type PDFPage } from '@cantoo/pdf-lib';
import { compressImages, type ImageCompression, type ImageEncoder } from './compress-images';
import { dedupeStreams } from './dedupe';
import { dropStandardFonts } from './fonts';
import { PdfError } from './errors';
import { pruneUnreachable } from './objects';
import { sanitizePages, type SanitizeReport } from './sanitize';

export type Rotation = 0 | 90 | 180 | 270;

/**
 * Copy `indices` of `doc` to the end of `output`, adding the extra turn asked for each page.
 * Returns the copies, in order.
 */
export async function appendPages(
  output: PDFDocument,
  doc: PDFDocument,
  indices: readonly number[],
  rotations: Readonly<Record<number, Rotation>> = {},
): Promise<PDFPage[]> {
  const pages = await output.copyPages(doc, [...indices]);
  pages.forEach((page, position) => {
    const turn = rotations[indices[position] ?? -1] ?? 0;
    if (turn) page.setRotation(degrees((page.getRotation().angle + turn) % 360));
    output.addPage(page);
  });
  return pages;
}

export interface FinishOptions {
  /** Title stored in the document's metadata. */
  readonly title?: string | undefined;
  /** Make the file smaller: drop built-in fonts, and re-encode large images with `encodeImage`. */
  readonly compress?: ImageCompression | undefined;
  /** Supplied by the worker, which has a canvas; without it images are left as they are. */
  readonly encodeImage?: ImageEncoder | undefined;
}

/** Strip active content, share repeated streams, shrink images if asked, stamp our metadata and save. */
export async function finishDocument(
  output: PDFDocument,
  { title, compress, encodeImage }: FinishOptions = {},
): Promise<{ bytes: Uint8Array; report: SanitizeReport }> {
  const report = sanitizePages(output);
  output.setProducer('pdf.jakub.page');
  output.setCreator('pdf.jakub.page');
  if (title) output.setTitle(title);
  dedupeStreams(output.context);
  if (compress) {
    // A full copy of a font every viewer has built in is pure weight.
    dropStandardFonts(output);
    if (encodeImage) await compressImages(output, compress, encodeImage);
  }
  pruneUnreachable(output.context);
  return { bytes: await output.save(), report };
}

/** Throws unless `pages` is a non-empty list of valid zero-based indices. */
export function checkPages(pages: readonly number[], pageCount: number, name: string): void {
  const valid = pages.every((index) => Number.isInteger(index) && index >= 0 && index < pageCount);
  if (pages.length === 0 || !valid) {
    throw new PdfError('invalid-pages', `Some of the chosen pages aren’t in “${name}”.`, name);
  }
}
