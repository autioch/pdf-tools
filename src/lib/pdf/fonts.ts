import { PDFDict, PDFName, PDFStream, type PDFDocument } from '@cantoo/pdf-lib';
import { dictOf, indirectObjects, refsIn } from './objects';

/** An embedded font and the bytes it takes up. */
export interface PdfFont {
  /** PostScript name without the subset tag, e.g. "Inter-Regular". */
  readonly name: string;
  /** Only the characters the document uses are embedded. */
  readonly subset: boolean;
  /** Encoded size of the font file. */
  readonly bytes: number;
}

const FONT_FILE_KEYS = ['FontFile', 'FontFile2', 'FontFile3'];
/** Subset fonts carry a six-letter tag: `ABCDEF+Inter-Regular`. */
const SUBSET_TAG = /^[A-Z]{6}\+/;

/** The 14 fonts every PDF viewer has built in, so a file never needs to carry them. */
const STANDARD_FONTS = new Set([
  'Helvetica',
  'Helvetica-Bold',
  'Helvetica-Oblique',
  'Helvetica-BoldOblique',
  'Times-Roman',
  'Times-Bold',
  'Times-Italic',
  'Times-BoldItalic',
  'Courier',
  'Courier-Bold',
  'Courier-Oblique',
  'Courier-BoldOblique',
  'Symbol',
  'ZapfDingbats',
]);

const fontName = (descriptor: PDFDict): string | undefined => {
  const value = descriptor.lookup(PDFName.of('FontName'));
  return value instanceof PDFName ? value.decodeText() : undefined;
};

/** Embedded fonts, biggest first. A font file shared by several fonts is listed once. */
export function listFonts(doc: PDFDocument): PdfFont[] {
  const seen = new Set<string>();
  const fonts: PdfFont[] = [];
  for (const [, object] of indirectObjects(doc.context)) {
    const dict = dictOf(object);
    if (dict?.get(PDFName.of('Type')) !== PDFName.of('FontDescriptor')) continue;
    let bytes = 0;
    for (const key of FONT_FILE_KEYS) {
      for (const ref of refsIn(dict.get(PDFName.of(key)))) {
        const file = doc.context.lookup(ref);
        if (seen.has(ref.toString()) || !(file instanceof PDFStream)) continue;
        seen.add(ref.toString());
        bytes += file.getContentsSize();
      }
    }
    if (bytes === 0) continue;
    const full = fontName(dict) ?? 'Unnamed font';
    fonts.push({ name: full.replace(SUBSET_TAG, ''), subset: SUBSET_TAG.test(full), bytes });
  }
  return fonts.sort((a, b) => b.bytes - a.bytes);
}

const baseFont = (font: PDFDict): string => {
  const value = font.lookup(PDFName.of('BaseFont'));
  return value instanceof PDFName ? value.decodeText().replace(SUBSET_TAG, '') : 'Unnamed font';
};

/**
 * Fonts the file uses but doesn't carry, so each viewer draws the text with a font of its own,
 * which can look different or miss characters. The 14 standard fonts are left out: every viewer
 * has them. Type 3 fonts draw their glyphs inside the file, so they count as carried.
 */
export function listUnembeddedFonts(doc: PDFDocument): string[] {
  const missing = new Set<string>();
  for (const [, object] of indirectObjects(doc.context)) {
    const font = dictOf(object);
    if (font?.get(PDFName.of('Type')) !== PDFName.of('Font')) continue;
    const subtype = font.get(PDFName.of('Subtype'));
    // A composite font's glyphs live in its descendant, which is listed on its own.
    if (subtype === PDFName.of('Type3') || subtype === PDFName.of('Type0')) continue;
    const name = baseFont(font);
    if (STANDARD_FONTS.has(name)) continue;
    const descriptor = font.lookup(PDFName.of('FontDescriptor'));
    const embedded =
      descriptor instanceof PDFDict &&
      FONT_FILE_KEYS.some((key) => descriptor.has(PDFName.of(key)));
    if (!embedded) missing.add(name);
  }
  return [...missing].sort();
}

/**
 * Drop full embedded copies of the 14 standard fonts from simple (Type1) fonts: viewers have
 * them built in. Subsets and other font types stay, since their glyphs or encodings may differ.
 * Returns how many fonts now use the built-in copy.
 */
export function dropStandardFonts(doc: PDFDocument): number {
  let dropped = 0;
  for (const [, object] of indirectObjects(doc.context)) {
    const font = dictOf(object);
    if (font?.get(PDFName.of('Type')) !== PDFName.of('Font')) continue;
    if (font.get(PDFName.of('Subtype')) !== PDFName.of('Type1')) continue;
    const descriptor = font.lookup(PDFName.of('FontDescriptor'));
    if (!(descriptor instanceof PDFDict)) continue;
    const name = fontName(descriptor);
    if (!name || !STANDARD_FONTS.has(name)) continue;
    const keys = FONT_FILE_KEYS.map((key) => PDFName.of(key)).filter((key) => descriptor.has(key));
    if (keys.length === 0) continue;
    for (const key of keys) descriptor.delete(key);
    font.set(PDFName.of('BaseFont'), PDFName.of(name));
    dropped++;
  }
  return dropped;
}
