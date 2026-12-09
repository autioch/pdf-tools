import { degrees, type PDFDocument, type PDFPage } from '@cantoo/pdf-lib';
import { compressImages, type ImageCompression, type ImageEncoder } from './compress-images';
import { dedupeStreams } from './dedupe';
import { dropStandardFonts } from './fonts';
import { PdfError } from './errors';
import { pruneUnreachable } from './objects';
import { sanitizePages, type SanitizeReport } from './sanitize';

export type Rotation = 0 | 90 | 180 | 270;

/**
 * Copy `indices` of `doc` to the end of `output`, adding the extra turn asked for each page.
 * Returns the copies, in order.
 */
export async function appendPages(
  output: PDFDocument,
  doc: PDFDocument,
  indices: readonly number[],
  rotations: Readonly<Record<number, Rotation>> = {},
): Promise<PDFPage[]> {
  const pages = await output.copyPages(doc, [...indices]);
  pages.forEach((page, position) => {
    const turn = rotations[indices[position] ?? -1] ?? 0;
    if (turn) page.setRotation(degrees((page.getRotation().angle + turn) % 360));
    output.addPage(page);
  });
  return pages;
}

export interface FinishOptions {
  /** Title stored in the document's metadata. */
  readonly title?: string | undefined;
  /** Make the file smaller: drop built-in fonts, and re-encode large images with `encodeImage`. */
  readonly compress?: ImageCompression | undefined;
  /** Supplied by the worker, which has a canvas; without it images are left as they are. */
  readonly encodeImage?: ImageEncoder | undefined;
  /** Encrypt the file (AES-256) so it opens only with this password. */
  readonly password?: string | undefined;
}

/** Everything allowed: the password guards opening the file, not what its reader may do. */
const ALL_PERMISSIONS = {
  printing: 'highResolution',
  modifying: true,
  copying: true,
  annotating: true,
  fillingForms: true,
  contentAccessibility: true,
  documentAssembly: true,
} as const;

/**
 * An owner password nobody sees. PDF viewers that honor permissions let the owner password
 * lift them; with every permission granted there's nothing to lift, so it only has to be unguessable.
 */
function randomOwnerPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Strip active content, share repeated streams, shrink images if asked, stamp our metadata,
 * encrypt if a password is given, and save.
 */
export async function finishDocument(
  output: PDFDocument,
  { title, compress, encodeImage, password }: FinishOptions = {},
): Promise<{ bytes: Uint8Array; report: SanitizeReport }> {
  const report = sanitizePages(output);
  output.setProducer('pdf.jakub.page');
  output.setCreator('pdf.jakub.page');
  if (title) output.setTitle(title);
  dedupeStreams(output.context);
  if (compress) {
    // A full copy of a font every viewer has built in is pure weight.
    dropStandardFonts(output);
    if (encodeImage) await compressImages(output, compress, encodeImage);
  }
  pruneUnreachable(output.context);
  if (password) {
    output.encrypt({
      userPassword: password,
      ownerPassword: randomOwnerPassword(),
      permissions: ALL_PERMISSIONS,
    });
  }
  return { bytes: await output.save(), report };
}

/** Throws unless `pages` is a non-empty list of valid zero-based indices. */
export function checkPages(pages: readonly number[], pageCount: number, name: string): void {
  const valid = pages.every((index) => Number.isInteger(index) && index >= 0 && index < pageCount);
  if (pages.length === 0 || !valid) {
    throw new PdfError('invalid-pages', `Some of the chosen pages aren’t in “${name}”.`, name);
  }
}
