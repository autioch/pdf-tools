import { PDFName } from '@cantoo/pdf-lib';
import { detectFeatures } from './features';
import { loadDocument } from './load';
import { readMetadata, readVersion } from './metadata';
import { summarizePageSizes } from './page-sizes';
import { listFonts } from './fonts';
import { measureSize } from './size-breakdown';
import { extractExcerpt } from './text/excerpt';
import type { PdfInfo, PdfSource } from './types';

/** Read what's worth showing about a PDF. Throws {@link PdfError} for unreadable files. */
export async function inspectPdf(source: PdfSource): Promise<PdfInfo> {
  const head = source.bytes.slice(0, 1024);
  const totalBytes = source.bytes.length;
  const { doc, limitsOnly, restrictions } = await loadDocument(
    source.bytes,
    source.name,
    source.password,
  );

  const catalogVersion = doc.catalog.get(PDFName.of('Version'));
  const pages = doc.getPages().map((page) => {
    const { width, height } = page.getSize();
    const quarterTurn = page.getRotation().angle % 180 !== 0;
    return quarterTurn ? { width: height, height: width } : { width, height };
  });
  const { size, imageCount } = measureSize(doc, totalBytes);

  return {
    pageCount: pages.length,
    version: readVersion(
      head,
      catalogVersion instanceof PDFName ? catalogVersion.decodeText() : null,
    ),
    pageSizes: summarizePageSizes(pages),
    firstPage: pages[0] ?? null,
    metadata: readMetadata(doc),
    size,
    imageCount,
    fonts: listFonts(doc),
    features: detectFeatures(doc),
    excerpt: extractExcerpt(doc),
    limitsOnly,
    restrictions,
  };
}
