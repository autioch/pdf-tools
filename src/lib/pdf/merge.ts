import { PDFDocument } from 'pdf-lib';
import { PdfError } from './errors';
import { loadDocument } from './load';
import type { PdfSource } from './types';

/** A merge input. Without `pages`, every page is used. */
export interface MergeSource extends PdfSource {
  /** Zero-based page indices to copy, in the order given. */
  readonly pages?: readonly number[] | undefined;
}

export interface MergeOptions {
  /** Title stored in the output document's metadata. */
  readonly title?: string;
}

/**
 * Concatenate the pages of `sources`, in order, into a single new PDF.
 * Throws {@link PdfError} if the input is empty, any source cannot be read, or a page list
 * is empty or points outside its document.
 */
export async function mergePdfs(
  sources: readonly MergeSource[],
  options: MergeOptions = {},
): Promise<Uint8Array> {
  if (sources.length === 0) {
    throw new PdfError('empty-input', 'No files to merge.');
  }

  const output = await PDFDocument.create();
  for (const source of sources) {
    const doc = await loadDocument(source.bytes, source.name);
    const pages = await output.copyPages(doc, pickPages(source, doc.getPageCount()));
    for (const page of pages) output.addPage(page);
  }

  output.setProducer('pdf.jakub.page');
  output.setCreator('pdf.jakub.page');
  if (options.title) output.setTitle(options.title);

  return output.save();
}

function pickPages(source: MergeSource, pageCount: number): number[] {
  if (!source.pages) return Array.from({ length: pageCount }, (_, index) => index);
  const valid = source.pages.every(
    (index) => Number.isInteger(index) && index >= 0 && index < pageCount,
  );
  if (source.pages.length === 0 || !valid) {
    throw new PdfError(
      'invalid-pages',
      `Some of the chosen pages aren’t in “${source.name}”.`,
      source.name,
    );
  }
  return [...source.pages];
}
