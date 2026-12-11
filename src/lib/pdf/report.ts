import { PDFDict, PDFName, PDFStream, type PDFDocument, type PDFPage } from '@cantoo/pdf-lib';
import { detectFeatures } from './features';
import { listFonts, listUnembeddedFonts } from './fonts';
import { loadDocument } from './load';
import { readMetadata } from './metadata';
import { readEncryption, type PdfPermissions } from './permissions';
import type { PdfSource } from './types';

/** What a finished PDF holds, to show after saving it. */
export interface PdfReport {
  readonly pageCount: number;
  readonly bytes: number;
  /** Fonts carried in the file, by name. */
  readonly fonts: readonly string[];
  /** Fonts used but not carried; viewers swap in their own (see `listUnembeddedFonts`). */
  readonly missingFonts: readonly string[];
  /** Pages with text a reader can search and copy, rather than only pictures of text. */
  readonly textPages: number;
  readonly formFields: number;
  /** Links to web addresses. */
  readonly links: number;
  readonly bookmarks: boolean;
  /** Tagged for screen readers (see `PdfFeatures.tagged`). */
  readonly tagged: boolean;
  /** The document's language, e.g. "en-US"; null when not set. */
  readonly language: string | null;
  /** JavaScript or attachments; the merge removes both, so this should stay false. */
  readonly scripts: boolean;
  readonly attachments: boolean;
  /** Opens only with a password (not just limited by an owner password). */
  readonly locked: boolean;
  /** What the file's owner password forbids; null when nothing. */
  readonly restrictions: PdfPermissions | null;
  readonly title: string | null;
  readonly author: string | null;
}

/** Nested form XObjects followed when looking for fonts; real files nest one or two. */
const MAX_FORM_DEPTH = 8;

/** True when the resources, or those of a form drawn with them, hold a font. */
function hasFonts(resources: PDFDict | undefined, seen: Set<PDFDict>, depth = 0): boolean {
  if (!resources || seen.has(resources) || depth > MAX_FORM_DEPTH) return false;
  seen.add(resources);
  const fonts = resources.lookupMaybe(PDFName.of('Font'), PDFDict);
  if (fonts && fonts.keys().length > 0) return true;
  const xObjects = resources.lookupMaybe(PDFName.of('XObject'), PDFDict);
  for (const key of xObjects?.keys() ?? []) {
    const form = xObjects?.lookup(key);
    if (!(form instanceof PDFStream) || form.dict.get(PDFName.of('Subtype')) !== PDFName.of('Form'))
      continue;
    const inner = form.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
    if (hasFonts(inner, seen, depth + 1)) return true;
  }
  return false;
}

// A page that draws text needs a font; a scan without a text layer has none. A font kept only
// for a page number still counts, which is close enough for a summary.
const hasText = (page: PDFPage): boolean => hasFonts(page.node.Resources(), new Set());

const countTextPages = (doc: PDFDocument): number => doc.getPages().filter(hasText).length;

/** Read a finished PDF for the summary shown after saving. Throws {@link PdfError} if unreadable. */
export async function reportPdf({ name, bytes, password }: PdfSource): Promise<PdfReport> {
  const { encrypted, restrictions } = await readEncryption(bytes);
  const { doc, limitsOnly } = await loadDocument(bytes, name, password);
  const features = detectFeatures(doc);
  const { title, author } = readMetadata(doc);
  return {
    pageCount: doc.getPageCount(),
    bytes: bytes.length,
    fonts: [...new Set(listFonts(doc).map((font) => font.name))].sort(),
    missingFonts: listUnembeddedFonts(doc),
    textPages: countTextPages(doc),
    formFields: features.formFields,
    links: features.links,
    bookmarks: features.bookmarks,
    tagged: features.tagged,
    language: features.language,
    scripts: features.javascript,
    attachments: features.attachments,
    locked: encrypted && !limitsOnly && password !== '',
    restrictions,
    title,
    author,
  };
}
