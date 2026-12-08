import { PDFArray, PDFDict, type PDFDocument } from '@cantoo/pdf-lib';
import { indirectObjects, name, walkDicts } from './objects';
import { knownRiskyActionKind, riskyAnnotationKind } from './sanitize';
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

type ActiveContent = Pick<PdfFeatures, 'javascript' | 'attachments' | 'riskyActions'>;

/** Scan every dictionary for the kinds of active content the merge removes. */
function scanActiveContent(doc: PDFDocument): ActiveContent {
  const found = { javascript: false, attachments: false, riskyActions: false };
  const visit = (dict: PDFDict) => {
    const kind = knownRiskyActionKind(dict) ?? riskyAnnotationKind(dict);
    if (kind === 'scripts') found.javascript = true;
    else if (kind === 'attachments') found.attachments = true;
    else if (kind) found.riskyActions = true;
    if (dict.has(name('EF')) || dict.get(name('Type')) === name('EmbeddedFile')) {
      found.attachments = true;
    }
  };
  for (const [, object] of indirectObjects(doc.context)) {
    walkDicts(object, visit);
    if (found.javascript && found.attachments && found.riskyActions) break;
  }
  return found;
}

export function detectFeatures(doc: PDFDocument): PdfFeatures {
  return { forms: hasFormFields(doc), bookmarks: hasBookmarks(doc), ...scanActiveContent(doc) };
}
