import { PDFStream, type PDFDocument } from '@cantoo/pdf-lib';
import { dictOf, indirectObjects, name, refsIn } from './objects';
import type { PdfSizeBreakdown } from './types';

const FONT_FILE_KEYS = ['FontFile', 'FontFile2', 'FontFile3'].map(name);

/**
 * Attribute the file's bytes to images, fonts, page content, attachments and metadata by
 * summing the encoded length of their streams. Whatever is left counts as "other".
 */
export function measureSize(
  doc: PDFDocument,
  totalBytes: number,
): { size: PdfSizeBreakdown; imageCount: number } {
  const fontFiles = new Set<string>();
  const masks = new Set<string>();
  const contents = new Set<string>();

  for (const page of doc.getPages()) {
    for (const ref of refsIn(page.node.get(name('Contents')))) contents.add(ref.toString());
  }
  for (const [, object] of indirectObjects(doc.context)) {
    const dict = dictOf(object);
    if (!dict) continue;
    if (dict.get(name('Type')) === name('FontDescriptor')) {
      for (const key of FONT_FILE_KEYS) {
        for (const ref of refsIn(dict.get(key))) fontFiles.add(ref.toString());
      }
    }
    for (const ref of refsIn(dict.get(name('SMask')))) masks.add(ref.toString());
  }

  let images = 0;
  let fonts = 0;
  let content = 0;
  let attachments = 0;
  let metadata = 0;
  let imageCount = 0;
  for (const [key, object] of indirectObjects(doc.context)) {
    if (!(object instanceof PDFStream)) continue;
    const bytes = object.getContentsSize();
    const subtype = object.dict.get(name('Subtype'));
    const type = object.dict.get(name('Type'));
    if (subtype === name('Image')) {
      images += bytes;
      if (!masks.has(key)) imageCount += 1;
    } else if (fontFiles.has(key)) {
      fonts += bytes;
    } else if (contents.has(key) || subtype === name('Form')) {
      content += bytes;
    } else if (type === name('EmbeddedFile')) {
      attachments += bytes;
    } else if (type === name('Metadata')) {
      metadata += bytes;
    }
  }

  const other = Math.max(0, totalBytes - images - fonts - content - attachments - metadata);
  return {
    size: { total: totalBytes, images, fonts, content, attachments, metadata, other },
    imageCount,
  };
}
