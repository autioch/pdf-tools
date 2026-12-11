import {
  degrees,
  PageSizes,
  PDFObjectCopier,
  PDFPage,
  PDFPageLeaf,
  type PDFDocument,
} from '@cantoo/pdf-lib';
import { compressImages, type ImageCompression, type ImageEncoder } from './compress-images';
import { dedupeStreams } from './dedupe';
import { dropStandardFonts } from './fonts';
import { PdfError } from './errors';
import { flattenAnnotations } from './flatten';
import { writeXmp } from './xmp';
import { addPageNumbers, type PageNumberPosition } from './page-numbers';
import { addWatermark, type TextDrawer, type Watermark } from './watermark';
import { fitPages, type PageSize } from './page-size';
import { shownPage } from './page-space';
import { pruneUnreachable } from './objects';
import { ALL_ALLOWED, toEncryptPermissions, type PdfPermissions } from './permissions';
import { sanitizePages, type SanitizeReport } from './sanitize';
import { copyTags, dropTags, pruneTagLinks } from './tags';

export type Rotation = 0 | 90 | 180 | 270;

/** In a page list, adds a blank page instead of copying one. */
const BLANK_PAGE = -1;

/**
 * Copy every page of `doc`, in order, and its tag tree with them: one copier for both, so the
 * tree points at the copies.
 */
async function copyWhole(output: PDFDocument, doc: PDFDocument): Promise<PDFPage[]> {
  await doc.flush();
  const copier = PDFObjectCopier.for(doc.context, output.context);
  const pages = doc.getPages().map((page) => {
    const ref = copier.copy(page.ref);
    const node = output.context.lookup(ref);
    if (!(node instanceof PDFPageLeaf)) throw new Error('A copied page is not a page.');
    return PDFPage.of(node, ref, output);
  });
  copyTags(doc, output, copier.copy);
  return pages;
}

/**
 * Copy `indices` of `doc` to the end of `output`, adding the extra turn asked for each page.
 * {@link BLANK_PAGE} adds a blank page the size of the page before it as shown, or of the
 * document's first page when it leads. When `indices` is every page in order, the tag tree
 * comes too ({@link finishDocument} keeps it only if nothing else was added). Returns the new
 * pages, in order.
 */
export async function appendPages(
  output: PDFDocument,
  doc: PDFDocument,
  indices: readonly number[],
  rotations: Readonly<Record<number, Rotation>> = {},
): Promise<PDFPage[]> {
  const whole =
    indices.length === doc.getPageCount() && indices.every((index, position) => index === position);
  const copies = whole
    ? await copyWhole(output, doc)
    : await output.copyPages(
        doc,
        indices.filter((index) => index !== BLANK_PAGE),
      );
  const pages: PDFPage[] = [];
  const first = doc.getPageCount() > 0 ? shownPage(doc.getPage(0)) : undefined;
  let size: [number, number] = first ? [first.width, first.height] : [...PageSizes.A4];
  for (const index of indices) {
    const copy = index === BLANK_PAGE ? undefined : copies.shift();
    if (!copy) {
      pages.push(output.addPage(size));
      continue;
    }
    const turn = rotations[index] ?? 0;
    if (turn) copy.setRotation(degrees((copy.getRotation().angle + turn) % 360));
    output.addPage(copy);
    const shown = shownPage(copy);
    size = [shown.width, shown.height];
    pages.push(copy);
  }
  return pages;
}

export interface FinishOptions {
  /** Title stored in the document's metadata. */
  readonly title?: string | undefined;
  /** Author stored in the document's metadata; none when empty. */
  readonly author?: string | undefined;
  /** Fit every page to this paper size. */
  readonly pageSize?: PageSize | undefined;
  /** Number the pages from 1 at this spot. */
  readonly pageNumbers?: PageNumberPosition | undefined;
  /** Lay this text over every page; needs `drawText`. */
  readonly watermark?: Watermark | undefined;
  /** Supplied by the worker, which has a canvas; without it no watermark is drawn. */
  readonly drawText?: TextDrawer | undefined;
  /** Draw form fields and annotations (except links) into the pages and remove them. */
  readonly flatten?: boolean | undefined;
  /** Make the file smaller: drop built-in fonts, and re-encode large images with `encodeImage`. */
  readonly compress?: ImageCompression | undefined;
  /** Supplied by the worker, which has a canvas; without it images are left as they are. */
  readonly encodeImage?: ImageEncoder | undefined;
  /** Encrypt the file (AES-256) so it opens only with this password. */
  readonly password?: string | undefined;
  /** Limits to carry over from the sources; the file then opens without a password, limited. */
  readonly restrictions?: PdfPermissions | null | undefined;
  /** The pages came from several files, so a tag tree copied with one of them is dropped. */
  readonly mixed?: boolean | undefined;
}

/**
 * An owner password nobody sees. Viewers that honor permissions let the owner password lift
 * them, so it must be unguessable; nobody needs it, since a password only guards opening.
 */
function randomOwnerPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Strip active content, flatten forms if asked, share repeated streams, shrink images if asked, stamp our metadata,
 * encrypt if a password is given, and save.
 */
export async function finishDocument(
  output: PDFDocument,
  {
    title,
    author,
    pageSize,
    pageNumbers,
    watermark,
    drawText,
    flatten,
    compress,
    encodeImage,
    password,
    restrictions,
    mixed,
  }: FinishOptions = {},
): Promise<{ bytes: Uint8Array; report: SanitizeReport }> {
  const report = sanitizePages(output);
  // After sanitizing, so removed attachments aren't drawn; before fitting, so what's drawn
  // scales with the page.
  if (flatten) flattenAnnotations(output);
  // After both, which remove annotations the tag tree may still point at.
  if (mixed) dropTags(output);
  else pruneTagLinks(output);
  // Before the numbers, so they sit on the new paper, not on the scaled content.
  if (pageSize) fitPages(output, pageSize);
  // Under the numbers, so they stay readable on a strong watermark.
  if (watermark && drawText) await addWatermark(output, watermark, drawText);
  if (pageNumbers) addPageNumbers(output, pageNumbers);
  output.setProducer('pdf.jakub.page');
  output.setCreator('pdf.jakub.page');
  if (title) output.setTitle(title);
  if (author) output.setAuthor(author);
  writeXmp(output);
  dedupeStreams(output.context);
  if (compress) {
    // A full copy of a font every viewer has built in is pure weight.
    dropStandardFonts(output);
    if (encodeImage) await compressImages(output, compress, encodeImage);
  }
  pruneUnreachable(output.context);
  if (password || restrictions) {
    output.encrypt({
      // Empty with only restrictions: every viewer opens it without asking.
      userPassword: password ?? '',
      ownerPassword: randomOwnerPassword(),
      permissions: toEncryptPermissions(restrictions ?? ALL_ALLOWED),
    });
  }
  // Fields keep the appearances they came with; drawing a form's fields (flatten) also makes
  // pdf-lib cache a form that save() would redraw, after the fields are gone.
  return { bytes: await output.save({ updateFieldAppearances: false }), report };
}

/** Throws unless `pages` is a non-empty list of valid zero-based indices. */
export function checkPages(pages: readonly number[], pageCount: number, name: string): void {
  const valid = pages.every(
    (index) => index === BLANK_PAGE || (Number.isInteger(index) && index >= 0 && index < pageCount),
  );
  if (pages.length === 0 || !valid) {
    throw new PdfError('invalid-pages', `Some of the chosen pages aren’t in “${name}”.`, name);
  }
}
