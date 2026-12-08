import { degrees, type PDFDocument } from '@cantoo/pdf-lib';
import { PdfError } from './errors';
import { pruneUnreachable } from './objects';
import { sanitizePages, type SanitizeReport } from './sanitize';

export type Rotation = 0 | 90 | 180 | 270;

/** Copy `indices` of `doc` to the end of `output`, adding the extra turn asked for each page. */
export async function appendPages(
  output: PDFDocument,
  doc: PDFDocument,
  indices: readonly number[],
  rotations: Readonly<Record<number, Rotation>> = {},
): Promise<void> {
  const pages = await output.copyPages(doc, [...indices]);
  pages.forEach((page, position) => {
    const turn = rotations[indices[position] ?? -1] ?? 0;
    if (turn) page.setRotation(degrees((page.getRotation().angle + turn) % 360));
    output.addPage(page);
  });
}

/** Strip active content, stamp our metadata and save. */
export async function finishDocument(
  output: PDFDocument,
  title?: string,
): Promise<{ bytes: Uint8Array; report: SanitizeReport }> {
  const report = sanitizePages(output);
  output.setProducer('pdf.jakub.page');
  output.setCreator('pdf.jakub.page');
  if (title) output.setTitle(title);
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
