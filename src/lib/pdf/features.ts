import { PDFArray, PDFDict, PDFString, PDFHexString, type PDFDocument } from '@cantoo/pdf-lib';
import { indirectObjects, name, walkDicts } from './objects';
import { knownRiskyActionKind, riskyAnnotationKind } from './sanitize';
import type { PdfFeatures } from './types';

/** Fields a person fills in: the leaves of the AcroForm field tree, not their parent groups. */
function countFormFields(doc: PDFDocument): number {
  const acroForm = doc.catalog.lookupMaybe(name('AcroForm'), PDFDict);
  const roots = acroForm?.lookupMaybe(name('Fields'), PDFArray);
  if (!roots) return 0;
  let count = 0;
  const seen = new Set<PDFDict>();
  const stack = roots.asArray().map((item) => doc.context.lookup(item));
  for (let item = stack.pop(); item; item = stack.pop()) {
    // A crafted file can loop its field tree back on itself.
    if (!(item instanceof PDFDict) || seen.has(item)) continue;
    seen.add(item);
    const kids = item.lookupMaybe(name('Kids'), PDFArray);
    // Kids without a name of their own are the field's widgets on the page, not more fields.
    const fields = (kids?.asArray() ?? [])
      .map((kid) => doc.context.lookup(kid))
      .filter((kid) => kid instanceof PDFDict && kid.has(name('T')));
    if (fields.length > 0) stack.push(...fields);
    else count += 1;
  }
  return count;
}

/** A structure tree with at least one element. An empty one tells a screen reader nothing. */
function isTagged(doc: PDFDocument): boolean {
  const root = doc.catalog.lookupMaybe(name('StructTreeRoot'), PDFDict);
  return root?.has(name('K')) ?? false;
}

function readLanguage(doc: PDFDocument): string | null {
  try {
    return doc.getLanguage()?.trim() || null;
  } catch {
    // A malformed /Lang must not hide everything else the file has.
    return null;
  }
}

function hasBookmarks(doc: PDFDocument): boolean {
  const outlines = doc.catalog.lookupMaybe(name('Outlines'), PDFDict);
  return outlines?.has(name('First')) ?? false;
}

type ScannedContent = Pick<
  PdfFeatures,
  'javascript' | 'attachments' | 'riskyActions' | 'links' | 'signed'
>;

/** A signature value: a signature dictionary, or a signature field that holds one. */
const isSignature = (dict: PDFDict): boolean => {
  const type = dict.get(name('Type'));
  if (type === name('Sig') || type === name('DocTimeStamp')) return true;
  return dict.get(name('FT')) === name('Sig') && dict.has(name('V'));
};

/** Scan every dictionary for web links, and for the kinds of active content the merge removes. */
function scanContent(doc: PDFDocument): ScannedContent {
  const found = {
    javascript: false,
    attachments: false,
    riskyActions: false,
    links: 0,
    signed: false,
  };
  const isWebLink = (dict: PDFDict) => {
    if (dict.get(name('Subtype')) !== name('Link')) return false;
    const action = dict.lookupMaybe(name('A'), PDFDict);
    const uri = action?.get(name('URI'));
    return (
      action?.get(name('S')) === name('URI') &&
      (uri instanceof PDFString || uri instanceof PDFHexString)
    );
  };
  const visit = (dict: PDFDict) => {
    if (isWebLink(dict)) found.links += 1;
    if (isSignature(dict)) found.signed = true;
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
  }
  return found;
}

/**
 * What a PDF holds beyond its pages: forms, links, bookmarks, active content, signatures,
 * accessibility tags and language.
 */
export function detectFeatures(doc: PDFDocument): PdfFeatures {
  return {
    formFields: countFormFields(doc),
    bookmarks: hasBookmarks(doc),
    tagged: isTagged(doc),
    language: readLanguage(doc),
    ...scanContent(doc),
  };
}
