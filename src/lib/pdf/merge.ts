import { PDFDocument } from 'pdf-lib';
import { PdfError } from './errors';
import { loadDocument } from './load';
import type { PdfSource } from './types';

export interface MergeOptions {
  /** Title stored in the output document's metadata. */
  readonly title?: string;
}

/**
 * Concatenate all pages of `sources`, in order, into a single new PDF.
 * Throws {@link PdfError} if the input is empty or any source cannot be read.
 */
export async function mergePdfs(
  sources: readonly PdfSource[],
  options: MergeOptions = {},
): Promise<Uint8Array> {
  if (sources.length === 0) {
    throw new PdfError('empty-input', 'No files to merge.');
  }

  const output = await PDFDocument.create();
  for (const source of sources) {
    const doc = await loadDocument(source.bytes, source.name);
    const pages = await output.copyPages(doc, doc.getPageIndices());
    for (const page of pages) output.addPage(page);
  }

  output.setProducer('pdf.jakub.page');
  output.setCreator('pdf.jakub.page');
  if (options.title) output.setTitle(options.title);

  return output.save();
}
