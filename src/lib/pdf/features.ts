import { PDFArray, PDFDict, type PDFDocument } from 'pdf-lib';
import { indirectObjects, name, walkDicts } from './objects';
import type { PdfFeatures } from './types';

function hasFormFields(doc: PDFDocument): boolean {
  const acroForm = doc.catalog.lookupMaybe(name('AcroForm'), PDFDict);
  const fields = acroForm?.lookupMaybe(name('Fields'), PDFArray);
  return (fields?.size() ?? 0) > 0;
}

function hasBookmarks(doc: PDFDocument): boolean {
  const outlines = doc.catalog.lookupMaybe(name('Outlines'), PDFDict);
  return outlines?.has(name('First')) ?? false;
}

/** Scan every dictionary for JavaScript actions and embedded files. */
function scanActiveContent(doc: PDFDocument): Pick<PdfFeatures, 'javascript' | 'attachments'> {
  let javascript = false;
  let attachments = false;
  const visit = (dict: PDFDict) => {
    if (dict.has(name('JS')) || dict.get(name('S')) === name('JavaScript')) javascript = true;
    if (
      dict.has(name('EF')) ||
      dict.get(name('Type')) === name('EmbeddedFile') ||
      dict.get(name('Subtype')) === name('FileAttachment')
    ) {
      attachments = true;
    }
  };
  for (const [, object] of indirectObjects(doc.context)) {
    walkDicts(object, visit);
    if (javascript && attachments) break;
  }
  return { javascript, attachments };
}

export function detectFeatures(doc: PDFDocument): PdfFeatures {
  return { forms: hasFormFields(doc), bookmarks: hasBookmarks(doc), ...scanActiveContent(doc) };
}
