import { loadDocument } from './load';
import type { PdfInfo, PdfSource } from './types';

/** Read basic information about a PDF. Throws {@link PdfError} for unreadable files. */
export async function inspectPdf(source: PdfSource): Promise<PdfInfo> {
  const doc = await loadDocument(source.bytes, source.name);
  return { pageCount: doc.getPageCount() };
}
